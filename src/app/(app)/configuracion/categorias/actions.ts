"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getEspacioId } from "@/lib/queries/espacio";

export type CategoriaActionResult = { ok: true; id?: string } | { ok: false; error: string };

const crearCategoriaSchema = z.object({
  nombre: z.string().min(1, "Ingresa un nombre").max(60, "Máximo 60 caracteres"),
  tipo: z.enum(["ingreso", "gasto"]),
  categoriaPadreId: z.string().uuid().optional(),
  macroCategoria: z.enum(["necesidad", "deseo", "ahorro_deuda"]).optional(),
});

/**
 * Crea una categoría (sin padre) o subcategoría (con `categoriaPadreId`), doc
 * 5.1.3/5.2.7. El árbol es de exactamente 2 niveles -- una subcategoría nunca
 * puede colgar de otra subcategoría, y hereda tipo/macro_categoria de su
 * padre si no se especifican (el padre se deriva, mismo criterio que ya usa
 * el resto del sistema para categoria_padre_id).
 */
export async function crearCategoriaAction(input: unknown): Promise<CategoriaActionResult> {
  const parsed = crearCategoriaSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }
  const d = parsed.data;

  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  const supabase = await createClient();

  let tipo = d.tipo;
  let macroCategoria: string | null = d.macroCategoria ?? null;

  if (d.categoriaPadreId) {
    const { data: padre } = await supabase
      .from("categorias")
      .select("id,tipo,categoria_padre_id,macro_categoria")
      .eq("id", d.categoriaPadreId)
      .eq("espacio_id", espacioId)
      .eq("estado", "activo")
      .maybeSingle();
    if (!padre) return { ok: false, error: "La categoría padre no existe o está archivada." };
    if (padre.categoria_padre_id) {
      return { ok: false, error: "No se puede crear una subcategoría dentro de otra subcategoría." };
    }
    // La subcategoría siempre hereda tipo y macro-grupo de su padre -- son
    // propiedades del árbol, no algo que el usuario elija por hoja.
    tipo = padre.tipo as "ingreso" | "gasto";
    macroCategoria = padre.macro_categoria;
  }

  const { data: ultima } = await supabase
    .from("categorias")
    .select("orden")
    .eq("espacio_id", espacioId)
    .order("orden", { ascending: false })
    .limit(1)
    .maybeSingle();
  const orden = (ultima?.orden ?? 0) + 1;

  const { data, error } = await supabase
    .from("categorias")
    .insert({
      espacio_id: espacioId,
      nombre: d.nombre.trim(),
      tipo,
      macro_categoria: macroCategoria,
      categoria_padre_id: d.categoriaPadreId ?? null,
      orden,
    })
    .select("id")
    .single();

  if (error) {
    console.error("[crearCategoriaAction] insert:", error.message);
    return { ok: false, error: "No se pudo crear la categoría." };
  }

  revalidatePath("/configuracion/categorias");
  revalidatePath("/transacciones");
  return { ok: true, id: data.id };
}

const renombrarSchema = z.object({
  id: z.string().uuid(),
  nombre: z.string().min(1, "Ingresa un nombre").max(60, "Máximo 60 caracteres"),
});

export async function renombrarCategoriaAction(input: unknown): Promise<CategoriaActionResult> {
  const parsed = renombrarSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("categorias")
    .update({ nombre: parsed.data.nombre.trim() })
    .eq("id", parsed.data.id)
    .eq("espacio_id", espacioId);

  if (error) return { ok: false, error: "No se pudo renombrar la categoría." };

  revalidatePath("/configuracion/categorias");
  revalidatePath("/transacciones");
  return { ok: true };
}

/**
 * Archiva (soft delete, nunca DELETE) una categoría. Si es una categoría
 * padre, archiva también sus subcategorías activas -- una subcategoría
 * huérfana de un padre archivado no debería seguir ofreciéndose para
 * movimientos nuevos. Los movimientos ya registrados conservan la referencia
 * intacta (`categorias.id` nunca se borra) y `getCategorias({incluirArchivadas:true})`
 * las sigue resolviendo por nombre donde hace falta mostrar histórico.
 */
export async function archivarCategoriaAction(id: string): Promise<CategoriaActionResult> {
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  const supabase = await createClient();
  const { data: hijas } = await supabase
    .from("categorias")
    .select("id")
    .eq("categoria_padre_id", id)
    .eq("espacio_id", espacioId)
    .eq("estado", "activo");

  const ids = [id, ...(hijas ?? []).map((h) => h.id as string)];
  const { error } = await supabase
    .from("categorias")
    .update({ estado: "archivado", fecha_estado: new Date().toISOString() })
    .in("id", ids)
    .eq("espacio_id", espacioId);

  if (error) return { ok: false, error: "No se pudo archivar la categoría." };

  revalidatePath("/configuracion/categorias");
  revalidatePath("/transacciones");
  return { ok: true };
}

/** Reactiva una categoría archivada por error -- nada queda perdido para siempre. */
export async function reactivarCategoriaAction(id: string): Promise<CategoriaActionResult> {
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("categorias")
    .update({ estado: "activo", fecha_estado: new Date().toISOString() })
    .eq("id", id)
    .eq("espacio_id", espacioId);

  if (error) return { ok: false, error: "No se pudo reactivar la categoría." };

  revalidatePath("/configuracion/categorias");
  revalidatePath("/transacciones");
  return { ok: true };
}
