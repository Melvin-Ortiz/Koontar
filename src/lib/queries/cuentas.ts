import { createClient } from "@/lib/supabase/server";

/**
 * Cuenta real del espacio. `saldo_actual` llega como string (NUMERIC) — se pasa
 * a `money.ts`, nunca por Number(). La moneda viene embebida por la FK
 * `moneda_id → monedas` (la cuenta define la moneda; el movimiento la hereda).
 */
export interface CuentaDB {
  id: string;
  nombre: string;
  tipo: string; // tipo_cuenta: bancaria | efectivo | billetera_digital | bolsillo_virtual | inversion
  saldo_actual: string;
  cuenta_padre_id: string | null; // bolsillo virtual → cuenta real
  color: string | null;
  alias: string | null;
  moneda: { codigo_iso: string; simbolo: string } | null;
  // Última conciliación general de cuenta (doc 5.8.3) -- null hasta que el
  // usuario concilie por primera vez desde el libro de movimientos.
  saldo_conciliado_manual: string | null;
  fecha_ultima_conciliacion: string | null;
}

/** Cuentas activas del espacio (incluye bolsillos virtuales), con su moneda. */
export async function getCuentas(): Promise<CuentaDB[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cuentas")
    // saldo_actual::text: PostgREST serializa NUMERIC como número JS (float) por
    // defecto; el cast a texto lo mantiene como string exacto para money.ts —
    // el dinero nunca pasa por float (regla del proyecto).
    .select(
      "id,nombre,tipo,saldo_actual::text,cuenta_padre_id,color,alias,moneda:monedas(codigo_iso,simbolo),saldo_conciliado_manual::text,fecha_ultima_conciliacion",
    )
    .eq("estado", "activo")
    .order("created_at", { ascending: true });
  if (error) throw new Error(`getCuentas: ${error.message}`);
  return (data ?? []) as unknown as CuentaDB[];
}

/**
 * La primera cuenta principal (no bolsillo) del espacio -- usada como cuenta
 * de origen por defecto cuando una acción necesita fondear algo (crear el
 * bolsillo de una meta, aplicar un presupuesto) sin que el usuario elija
 * explícitamente una cuenta en ese paso.
 */
export async function getCuentaPrincipalId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("cuentas")
    .select("id")
    .eq("estado", "activo")
    .is("cuenta_padre_id", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}
