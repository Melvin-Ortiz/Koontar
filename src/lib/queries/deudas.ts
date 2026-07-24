import { createClient } from "@/lib/supabase/server";
import { getEspacioId } from "@/lib/queries/espacio";

export interface DeudaDB {
  id: string;
  nombre: string;
  entidad_acreedora: string | null;
  saldo_actual: string;
  tipo: string; // tipo_deuda: tarjeta_credito | prestamo_personal | hipoteca | vehicular | informal
  // Campos de amortización -- null para deuda informal/tarjeta sin tasa
  // definida (ver crearDeuda / crearTarjeta). Necesarios para editar y para
  // el simulador de estrategias (5.4.4).
  tasa_valor: string | null; // fracción NUMERIC, ej. "0.240000"
  tasa_tipo: string | null; // 'nominal' | 'efectiva'
  tasa_capitalizacion: string | null;
  sistema_amortizacion: string | null; // 'frances' | 'aleman' | 'americano'
  plazo_meses: number | null;
  cuota_fija: string | null;
  dia_pago: number | null;
  moneda: { codigo_iso: string } | null;
}

/** Obtiene las deudas activas del espacio del usuario. */
export async function getDeudas(): Promise<DeudaDB[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("deudas")
    .select(
      "id,nombre,entidad_acreedora,saldo_actual::text,tipo,tasa_valor::text,tasa_tipo,tasa_capitalizacion,sistema_amortizacion,plazo_meses,cuota_fija::text,dia_pago,moneda:monedas(codigo_iso)",
    )
    .eq("estado", "activo")
    .order("created_at", { ascending: true });

  if (error) throw new Error(`getDeudas: ${error.message}`);
  return (data ?? []) as unknown as DeudaDB[];
}

/**
 * IDs de deudas con al menos un pago (`pago_deuda`) ya registrado. Se usa
 * para decidir con criterio qué es seguro editar en una deuda existente
 * (editarDeudaAction): cambiar tasa/plazo/sistema de amortización de una
 * deuda con pagos ya hechos invalidaría el historial de cuotas, así que esos
 * campos quedan bloqueados una vez hay al menos un pago real.
 */
export async function getDeudaIdsConPagos(): Promise<Set<string>> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return new Set();

  const { data, error } = await supabase
    .from("movimientos")
    .select("deuda_id")
    .eq("espacio_id", espacioId)
    .eq("tipo", "pago_deuda")
    .eq("estado", "activo")
    .not("deuda_id", "is", null);

  if (error || !data) return new Set();
  return new Set(data.map((r) => r.deuda_id as string));
}
