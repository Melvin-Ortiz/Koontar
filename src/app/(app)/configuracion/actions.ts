"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEspacioId } from "@/lib/queries/espacio";

export type SeedResult =
  | { ok: true; sembradas: number }
  | { ok: true; yaSembrado: true }
  | { ok: false; error: string };

/**
 * Siembra el catálogo inicial de categorías del espacio clonando el catálogo
 * global `categoria_plantilla` a la tabla `categorias` del usuario. Son datos
 * EDITABLES (el usuario puede renombrar, agregar, quitar) — un punto de partida,
 * no una lista fija en código (documento maestro 5.2.1–5.2.7; regla "cero
 * números mágicos"). Idempotente: si el espacio ya tiene categorías, no hace
 * nada. Lo llamará el onboarding inicial y/o la pantalla de Configuración.
 *
 * Verificado en vivo contra el proyecto remoto: clona las 19 categorías
 * semilla vía RLS (el usuario puede leer el catálogo global e insertar en su
 * propio espacio).
 */
export async function sembrarCategoriasIniciales(): Promise<SeedResult> {
  const supabase = await createClient();

  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo para el usuario." };

  const { count } = await supabase
    .from("categorias")
    .select("id", { count: "exact", head: true })
    .eq("estado", "activo");
  if ((count ?? 0) > 0) return { ok: true, yaSembrado: true };

  const { data: plantilla, error: ePlantilla } = await supabase
    .from("categoria_plantilla")
    .select("id,nombre,tipo,macro_categoria,categoria_padre_id,icono,color,orden,etiqueta_default")
    .eq("estado", "activo");
  if (ePlantilla) return { ok: false, error: ePlantilla.message };
  if (!plantilla?.length) return { ok: false, error: "El catálogo global de categorías está vacío." };

  // 1. Separar categorías principales y subcategorías
  const principales = plantilla.filter((p) => !p.categoria_padre_id);
  const subcategorias = plantilla.filter((p) => p.categoria_padre_id);

  // 2. Insertar categorías principales
  const filasPrincipales = principales.map((p) => ({
    espacio_id: espacioId,
    nombre: p.nombre,
    tipo: p.tipo,
    macro_categoria: p.macro_categoria,
    icono: p.icono,
    color: p.color,
    orden: p.orden,
    plantilla_origen_id: p.id,
  }));

  const { data: insertadasPrincipales, error: eInsertPrincipales } = await supabase
    .from("categorias")
    .insert(filasPrincipales)
    .select("id, plantilla_origen_id");

  if (eInsertPrincipales) return { ok: false, error: eInsertPrincipales.message };

  // Crear mapa de plantilla_origen_id -> id clonado para categorías principales
  const mapaPadres = new Map<string, string>();
  insertadasPrincipales?.forEach((item) => {
    if (item.plantilla_origen_id) {
      mapaPadres.set(item.plantilla_origen_id, item.id);
    }
  });

  // 3. Insertar subcategorías asociando categoria_padre_id clonado
  const filasSub = subcategorias.map((p) => {
    const padreClonadoId = mapaPadres.get(p.categoria_padre_id!);
    return {
      espacio_id: espacioId,
      nombre: p.nombre,
      tipo: p.tipo,
      macro_categoria: p.macro_categoria,
      categoria_padre_id: padreClonadoId,
      icono: p.icono,
      color: p.color,
      orden: p.orden,
      plantilla_origen_id: p.id,
    };
  });

  let totalSembradas = filasPrincipales.length;
  const mapaSub = new Map<string, string>();

  if (filasSub.length > 0) {
    const { data: insertadasSub, error: eInsertSub } = await supabase
      .from("categorias")
      .insert(filasSub)
      .select("id, plantilla_origen_id");

    if (eInsertSub) return { ok: false, error: eInsertSub.message };

    insertadasSub?.forEach((item) => {
      if (item.plantilla_origen_id) {
        mapaSub.set(item.plantilla_origen_id, item.id);
      }
    });
    totalSembradas += filasSub.length;
  }

  // 4. Sembrar etiquetas por defecto asociadas a categorías/subcategorías
  const filasEtiquetas: { espacio_id: string; categoria_id: string; etiqueta: string }[] = [];
  plantilla.forEach((p) => {
    if (p.etiqueta_default) {
      const catClonadaId = mapaSub.get(p.id) || mapaPadres.get(p.id);
      if (catClonadaId) {
        filasEtiquetas.push({
          espacio_id: espacioId,
          categoria_id: catClonadaId,
          etiqueta: p.etiqueta_default,
        });
      }
    }
  });

  if (filasEtiquetas.length > 0) {
    const { error: eEtiquetas } = await supabase
      .from("etiquetas_por_categoria")
      .insert(filasEtiquetas);
    if (eEtiquetas) return { ok: false, error: eEtiquetas.message };
  }

  return { ok: true, sembradas: totalSembradas };
}

/**
 * Elimina permanentemente la cuenta del usuario y TODOS sus datos asociados.
 * Implementa el derecho de Cancelación (ARCO) conforme a la Ley 172-13 RD.
 *
 * Secuencia de borrado:
 *   1. Verificar usuario autenticado
 *   2. Eliminar espacio (ON DELETE CASCADE borra movimientos, categorías, cuentas, etc.)
 *   3. Eliminar usuario de Supabase Auth via Admin API (service_role)
 *   4. Redirigir al login con confirmación visual
 *
 * IMPORTANTE: Requiere SUPABASE_SERVICE_ROLE_KEY en variables de entorno.
 * Esta key NUNCA va al cliente — solo se usa en Server Actions/Route Handlers.
 */
export async function eliminarCuentaAction(): Promise<{ error: string } | never> {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();

  if (authError || !authData.user) {
    return { error: "No se pudo verificar tu sesión. Por favor, vuelve a iniciar sesión." };
  }

  const userId = authData.user.id;

  try {
    // 1. Obtener el espacio del usuario
    const { data: espacioData } = await supabase
      .from("espacios")
      .select("id")
      .eq("owner_id", userId)
      .maybeSingle();

    // 2. Eliminar espacio (CASCADE borra todo lo asociado por FK)
    if (espacioData?.id) {
      const { error: eEspacio } = await supabase
        .from("espacios")
        .delete()
        .eq("id", espacioData.id);

      if (eEspacio) {
        return { error: `Error al eliminar datos: ${eEspacio.message}` };
      }
    }

    // 3. Eliminar usuario de Auth con Admin API (requiere service_role key)
    const adminClient = createAdminClient();
    const { error: eAdmin } = await adminClient.auth.admin.deleteUser(userId);

    if (eAdmin) {
      return { error: `Error al eliminar la cuenta: ${eAdmin.message}` };
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error inesperado al eliminar la cuenta.";
    return { error: msg };
  }

  // 4. Redirigir al login con parámetro de confirmación
  redirect("/login?eliminada=1");
}
