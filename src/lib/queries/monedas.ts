import { createClient } from "@/lib/supabase/server";

export interface MonedaDB {
  id: string;
  codigo_iso: string;
  simbolo: string;
}

/** Catálogo global de monedas soportadas (DOP/USD/EUR). */
export async function getMonedasDisponibles(): Promise<MonedaDB[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("monedas")
    .select("id,codigo_iso,simbolo")
    .eq("estado", "activo")
    .order("codigo_iso");

  if (error) throw new Error(`getMonedasDisponibles: ${error.message}`);
  return data ?? [];
}
