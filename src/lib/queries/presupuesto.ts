import { createClient } from "@/lib/supabase/server";

export interface PresupuestoDB {
  id: string;
  periodo: string;
  fecha_inicio: string;
  fecha_fin: string;
  cerrado: boolean;
}

export interface PresupuestoLineaEjecucionDB {
  presupuesto_linea_id: string;
  presupuesto_id: string;
  categoria_id: string | null;
  objetivo_ahorro_id: string | null;
  modo_asignacion: "monto_fijo" | "porcentaje";
  monto_presupuestado: string;
  monto_real: string;
  varianza: string;
  categoria: {
    id: string;
    nombre: string;
    icono: string | null;
    color: string | null;
  } | null;
}

/** Obtiene el presupuesto activo actual del espacio. */
export async function getPresupuestoActual(): Promise<PresupuestoDB | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("presupuestos")
    .select("id,periodo,fecha_inicio,fecha_fin,cerrado")
    .eq("estado", "activo")
    .eq("cerrado", false)
    .order("fecha_inicio", { ascending: false })
    .maybeSingle();

  if (error) {
    console.error("Error getPresupuestoActual:", error.message);
    return null;
  }
  return data;
}

/** Obtiene las líneas de ejecución presupuestaria activas con su categoría. */
export async function getPresupuestoLineas(presupuestoId: string): Promise<PresupuestoLineaEjecucionDB[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("v_presupuesto_lineas_ejecucion")
    .select(
      "presupuesto_linea_id,presupuesto_id,categoria_id,objetivo_ahorro_id,modo_asignacion,monto_presupuestado::text,monto_real::text,varianza::text,categoria:categorias(id,nombre,icono,color)"
    )
    .eq("presupuesto_id", presupuestoId);

  if (error) {
    console.error("Error getPresupuestoLineas:", error.message);
    return [];
  }
  return (data ?? []) as unknown as PresupuestoLineaEjecucionDB[];
}
