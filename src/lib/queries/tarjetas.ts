import { createClient } from "@/lib/supabase/server";

export interface TarjetaDB {
  id: string;
  emisor: string;
  red: string | null;
  limite_credito: string;
  alias: string | null;
  deuda_id: string;
  dia_corte: number;
  dia_pago: number;
  formula_minimo_pct_capital: string;
  formula_minimo_cargo_fijo: string;
  formula_minimo_incluye_interes: boolean;
}

/** Obtiene las tarjetas de crédito activas del espacio del usuario. */
export async function getTarjetas(): Promise<TarjetaDB[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tarjetas_credito")
    .select(
      "id,emisor,red,limite_credito::text,alias,deuda_id,dia_corte,dia_pago,formula_minimo_pct_capital::text,formula_minimo_cargo_fijo::text,formula_minimo_incluye_interes",
    )
    .eq("estado", "activo")
    .order("created_at", { ascending: true });

  if (error) throw new Error(`getTarjetas: ${error.message}`);
  return (data ?? []) as unknown as TarjetaDB[];
}
