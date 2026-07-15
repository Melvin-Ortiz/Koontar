"use server";

import { createClient } from "@/lib/supabase/server";
import { getEspacioId } from "@/lib/queries/espacio";

export interface MapeoEtiqueta {
  categoria_id: string;
  etiqueta: string;
}

/**
 * Obtiene el mapa de etiquetas asignadas a las categorías/subcategorías
 * en el espacio del usuario actual.
 * Devuelve un objeto llave-valor: { [categoria_id]: etiqueta }
 */
export async function getEtiquetasEspacio(): Promise<Record<string, string>> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return {};

  const { data, error } = await supabase
    .from("etiquetas_por_categoria")
    .select("categoria_id, etiqueta")
    .eq("espacio_id", espacioId)
    .eq("estado", "activo");

  if (error) {
    console.error("Error al obtener etiquetas del espacio:", error.message);
    return {};
  }

  const mapeo: Record<string, string> = {};
  data?.forEach((row) => {
    mapeo[row.categoria_id] = row.etiqueta;
  });

  return mapeo;
}

/**
 * Asigna o actualiza la etiqueta de una categoría/subcategoría para el espacio actual.
 * Cumple con la regla de negocio de etiquetas configurables/editables por espacio.
 */
export async function actualizarEtiquetaCategoria(
  categoriaId: string,
  etiqueta: string
): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo para el usuario." };

  // Consultar si ya existe una asociación activa
  const { data: existente, error: eBusqueda } = await supabase
    .from("etiquetas_por_categoria")
    .select("id")
    .eq("espacio_id", espacioId)
    .eq("categoria_id", categoriaId)
    .eq("estado", "activo")
    .maybeSingle();

  if (eBusqueda) return { ok: false, error: eBusqueda.message };

  if (existente) {
    // Actualizar
    const { error: eUpdate } = await supabase
      .from("etiquetas_por_categoria")
      .update({ etiqueta, updated_at: new Date().toISOString() })
      .eq("id", existente.id);

    if (eUpdate) return { ok: false, error: eUpdate.message };
  } else {
    // Insertar
    const { error: eInsert } = await supabase
      .from("etiquetas_por_categoria")
      .insert({
        espacio_id: espacioId,
        categoria_id: categoriaId,
        etiqueta,
      });

    if (eInsert) return { ok: false, error: eInsert.message };
  }

  return { ok: true };
}
