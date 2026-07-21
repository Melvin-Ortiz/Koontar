import { createClient } from "@/lib/supabase/server";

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
    // Si la FK no tiene alias o falla el join de bolsillo, intentar select plano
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
