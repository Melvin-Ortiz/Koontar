"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { purgarAdjuntosDelEspacio } from "@/lib/adjuntos-purga";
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

  // espacio_id explícito -- sin este filtro, en cuanto exista membresía
  // multi-espacio este conteo contaría categorías de CUALQUIER espacio que
  // el usuario pueda leer vía RLS, no las del espacio que se está sembrando.
  const { count } = await supabase
    .from("categorias")
    .select("id", { count: "exact", head: true })
    .eq("espacio_id", espacioId)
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
 * Elimina la cuenta del usuario e invalida el acceso a TODOS sus datos
 * asociados. Implementa el derecho de Cancelación (ARCO) conforme a la
 * Ley 172-13 RD.
 *
 * Ninguna tabla de negocio (`cuentas`, `movimientos`, `deudas`, etc.) tiene
 * `ON DELETE CASCADE` hacia `espacios` -- son FK simples (verificado contra
 * todas las migraciones 0002-0016 + 20260715173842). Un DELETE físico de
 * `espacios` viola esas FK en cuanto el usuario tenga un solo registro real.
 * Además, `espacios` nunca tuvo columna `owner_id` (la relación usuario→
 * espacio vive en `espacio_miembros.usuario_id`), así que la búsqueda previa
 * nunca encontraba el espacio y el DELETE jamás se ejecutaba: la cuenta de
 * Auth se borraba pero todos los datos del usuario quedaban activos y
 * huérfanos en la base para siempre.
 *
 * Secuencia real (regla del proyecto: soft delete universal, nunca DELETE):
 *   1. Verificar usuario autenticado.
 *   2. Borrar los BYTES de los adjuntos del espacio en Storage. Es el único
 *      borrado físico de datos del usuario, y es obligado: los archivos no
 *      tienen columna `estado`, así que el soft delete no los alcanza y
 *      sobrevivían enteros al borrado de la cuenta. Ver el comentario en el
 *      cuerpo para por qué va primero y por qué aborta si falla.
 *   3. Anular `espacios` (mientras el usuario todavía es miembro activo, para
 *      que la policy de RLS lo permita).
 *   4. Anular la membresía en `espacio_miembros` -- esto por sí solo revoca,
 *      vía `fn_espacios_usuario_actual()`, el acceso RLS a absolutamente todo
 *      lo demás del espacio (cuentas, movimientos, metas, deudas, categorías,
 *      etc.), sin tener que tocar cada tabla una por una.
 *   5. Eliminar el usuario de Supabase Auth vía Admin API (esto sí es una
 *      eliminación física real y correcta: es la identidad/credenciales, no
 *      un registro financiero).
 *   6. Redirigir al login con confirmación visual.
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
  const ahora = new Date().toISOString();
  const motivo = "Cuenta eliminada por el usuario -- derecho de cancelación (Ley 172-13)";

  try {
    // 1. Ubicar la membresía activa del usuario (espacios no tiene owner_id).
    const { data: miembro, error: eMiembroSelect } = await supabase
      .from("espacio_miembros")
      .select("id, espacio_id")
      .eq("usuario_id", userId)
      .eq("estado", "activo")
      .maybeSingle();

    if (eMiembroSelect) {
      return { error: `Error al verificar tu espacio: ${eMiembroSelect.message}` };
    }

    if (miembro?.espacio_id) {
      // 2. Borrar los BYTES de los adjuntos antes de tocar nada más.
      //
      // Anular filas revoca el acceso, pero los archivos de Storage no tienen
      // `estado`: viven fuera del modelo de soft delete y sobrevivían intactos
      // al borrado de la cuenta. Un usuario que ejerce su derecho de
      // cancelación y deja atrás sus facturas escaneadas no ha cancelado nada.
      //
      // Va PRIMERO y aborta si falla. Es deliberado: en este punto todavía no
      // se ha destruido nada, así que reintentar es seguro e idempotente. Al
      // revés —seguir adelante y avisar— dejaría al usuario sin cuenta con la
      // que volver a intentarlo y sin forma de pedir el borrado otra vez.
      //
      // Se usa el cliente de servicio, no el del usuario: la RLS de Storage
      // exige membresía activa, y esta operación tiene que poder repetirse aunque
      // una ejecución anterior ya la hubiera anulado a medias.
      const almacenamiento = createAdminClient();
      try {
        const purga = await purgarAdjuntosDelEspacio(almacenamiento, miembro.espacio_id);
        if (purga.supervivientes.length > 0) {
          return {
            error:
              `No se pudieron borrar ${purga.supervivientes.length} archivo(s) adjunto(s). ` +
              "Tu cuenta NO se ha eliminado; inténtalo de nuevo en unos minutos.",
          };
        }
      } catch (e) {
        const detalle = e instanceof Error ? e.message : "error desconocido";
        return {
          error: `No se pudo acceder a tus archivos adjuntos (${detalle}). Tu cuenta NO se ha eliminado.`,
        };
      }

      // 3. Anular el espacio: la policy de update depende de que el
      // usuario siga siendo miembro activo en este momento.
      const { error: eEspacio } = await supabase
        .from("espacios")
        .update({ estado: "anulado", fecha_estado: ahora, motivo_estado: motivo })
        .eq("id", miembro.espacio_id);

      if (eEspacio) {
        return { error: `Error al eliminar datos: ${eEspacio.message}` };
      }

      // 4. Anular la membresía al final -- corta el acceso RLS a todo lo demás.
      const { error: eMiembroUpdate } = await supabase
        .from("espacio_miembros")
        .update({ estado: "anulado", fecha_estado: ahora, motivo_estado: motivo })
        .eq("id", miembro.id);

      if (eMiembroUpdate) {
        return { error: `Error al eliminar datos: ${eMiembroUpdate.message}` };
      }
    }

    // 5. Eliminar usuario de Auth con Admin API (requiere service_role key)
    const adminClient = createAdminClient();
    const { error: eAdmin } = await adminClient.auth.admin.deleteUser(userId);

    if (eAdmin) {
      return { error: `Error al eliminar la cuenta: ${eAdmin.message}` };
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error inesperado al eliminar la cuenta.";
    return { error: msg };
  }

  // 6. Redirigir al login con parámetro de confirmación
  redirect("/login?eliminada=1");
}
