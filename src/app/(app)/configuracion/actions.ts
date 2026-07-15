"use server";

import { createClient } from "@/lib/supabase/server";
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
