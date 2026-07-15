import { createClient } from "@/lib/supabase/server";

export interface TarjetaDB {
  id: string;
  emisor: string;
  red: string | null;
  limite_credito: string;
  alias: string | null;
  deuda_id: string;
}

/** Obtiene las tarjetas de crédito activas del espacio del usuario. */
export async function getTarjetas(): Promise<TarjetaDB[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tarjetas_credito")
    .select("id,emisor,red,limite_credito::text,alias,deuda_id")
    .eq("estado", "activo")
    .order("created_at", { ascending: true });

  if (error) throw new Error(`getTarjetas: ${error.message}`);
  return (data ?? []) as unknown as TarjetaDB[];
}
