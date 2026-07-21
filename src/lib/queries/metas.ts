"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export interface MetaDB {
  id: string;
  tipo: string;
  nombre: string;
  para_que: string | null;
  monto_objetivo: string | null;
  fecha_objetivo: string | null;
  prioridad: number | null;
  bolsillo_cuenta_id: string | null;
  bolsillo: {
    id: string;
    nombre: string;
    saldo_actual: string;
    color: string | null;
    icono: string | null;
  } | null;
}

/** Obtiene los objetivos de ahorro / metas activas del espacio con su bolsillo vinculado. */
export async function getMetas(): Promise<MetaDB[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("objetivos_ahorro")
    .select(
      "id,tipo,nombre,para_que,monto_objetivo::text,fecha_objetivo,prioridad,bolsillo_cuenta_id,bolsillo:cuentas!objetivos_ahorro_bolsillo_cuenta_id_fkey(id,nombre,saldo_actual::text,color,alias)"
    )
    .eq("estado", "activo")
    .order("created_at", { ascending: false });

  if (error) {
    const { data: fallback, error: eFallback } = await supabase
      .from("objetivos_ahorro")
      .select("id,tipo,nombre,para_que,monto_objetivo::text,fecha_objetivo,prioridad,bolsillo_cuenta_id")
      .eq("estado", "activo")
      .order("created_at", { ascending: false });

    if (eFallback) throw new Error(`getMetas: ${eFallback.message}`);
    return (fallback ?? []).map((m) => ({ ...m, bolsillo: null }));
  }

  return (data ?? []) as unknown as MetaDB[];
}

/**
 * Archiva una meta cambiando su estado a 'completado' o 'pausado'.
 */
export async function archivarMetaAction(id: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("objetivos_ahorro")
    .update({ estado: "completado" })
    .eq("id", id);

  if (!error) revalidatePath("/metas");
  return { ok: !error, error: error?.message };
}

/**
 * Elimina una meta (borrado lógico o físico).
 */
export async function eliminarMetaAction(id: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("objetivos_ahorro")
    .delete()
    .eq("id", id);

  if (!error) revalidatePath("/metas");
  return { ok: !error, error: error?.message };
}
