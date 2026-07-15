import { createClient } from "@/lib/supabase/server";

export interface DeudaDB {
  id: string;
  nombre: string;
  entidad_acreedora: string | null;
  saldo_actual: string;
  tipo: string; // tipo_deuda: tarjeta_credito | prestamo_personal | hipoteca | vehicular | informal
}

/** Obtiene las deudas activas del espacio del usuario. */
export async function getDeudas(): Promise<DeudaDB[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("deudas")
    .select("id,nombre,entidad_acreedora,saldo_actual::text,tipo")
    .eq("estado", "activo")
    .order("created_at", { ascending: true });

  if (error) throw new Error(`getDeudas: ${error.message}`);
  return (data ?? []) as unknown as DeudaDB[];
}
