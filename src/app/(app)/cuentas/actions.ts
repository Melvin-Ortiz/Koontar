"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getEspacioId } from "@/lib/queries/espacio";
import { parseMontoInput, dineroToNumericString } from "@/lib/money";
import type { CodigoMoneda } from "@/lib/format";

const TIPOS_CUENTA = [
  "bancaria",
  "efectivo",
  "billetera_digital",
  "bolsillo_virtual",
  "inversion",
] as const;

const cuentaSchema = z.object({
  nombre: z.string().min(1, "Ingresa un nombre"),
  tipo: z.enum(TIPOS_CUENTA),
  monedaId: z.string().uuid().optional(), // default: moneda base del espacio
  bancoId: z.string().uuid().optional(),
  cuentaPadreId: z.string().uuid().optional(), // solo bolsillo virtual
  saldoInicial: z.string().optional(), // saldo de apertura
});

export type CrearCuentaResult = { ok: true; id: string } | { ok: false; error: string };

/**
 * Crea una cuenta del espacio. Un espacio nace sin cuentas — el onboarding y la
 * pantalla de Cuentas usan esta acción para crear la primera. El `saldo_actual`
 * de apertura se escribe directo (el trigger de saldo solo actúa sobre
 * `movimientos`); de ahí en adelante lo mantiene el trigger.
 */
export async function crearCuenta(input: unknown): Promise<CrearCuentaResult> {
  const parsed = cuentaSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }
  const d = parsed.data;

  // Regla del CHECK chk_cuentas_bolsillo_padre (0005): bolsillo ⇔ tiene padre.
  if (d.tipo === "bolsillo_virtual" && !d.cuentaPadreId) {
    return { ok: false, error: "Un bolsillo virtual requiere una cuenta padre." };
  }
  if (d.tipo !== "bolsillo_virtual" && d.cuentaPadreId) {
    return { ok: false, error: "Solo un bolsillo virtual puede tener cuenta padre." };
  }

  const supabase = await createClient();
  // getEspacioId() -- no una query manual a espacios: es el único lugar del
  // proyecto que resolvía el espacio "a mano" (el primero activo por
  // created_at). Inofensivo hoy (1 espacio por usuario) pero se rompe en
  // cuanto exista membresía multi-espacio y getEspacioId() resuelva el
  // espacio "actual" con un criterio distinto al de esta query.
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };
  const { data: esp } = await supabase
    .from("espacios")
    .select("moneda_base_id")
    .eq("id", espacioId)
    .maybeSingle();
  if (!esp) return { ok: false, error: "No hay un espacio activo." };

  const monedaId = d.monedaId ?? esp.moneda_base_id;
  if (!monedaId) return { ok: false, error: "No se pudo determinar la moneda de la cuenta." };

  const { data: monedaRow } = await supabase
    .from("monedas")
    .select("codigo_iso")
    .eq("id", monedaId)
    .maybeSingle();
  const codigoMoneda = (monedaRow?.codigo_iso as CodigoMoneda) ?? "DOP";

  let saldo = "0.00";
  if (d.saldoInicial) {
    try {
      saldo = dineroToNumericString(parseMontoInput(d.saldoInicial, codigoMoneda));
    } catch {
      return { ok: false, error: "Saldo inicial inválido." };
    }
  }

  const fila: Record<string, unknown> = {
    espacio_id: espacioId,
    nombre: d.nombre,
    tipo: d.tipo,
    moneda_id: monedaId,
    saldo_actual: saldo,
  };
  if (d.bancoId) fila.banco_id = d.bancoId;
  if (d.cuentaPadreId) fila.cuenta_padre_id = d.cuentaPadreId;

  const { data, error } = await supabase.from("cuentas").insert(fila).select("id").single();
  if (error) {
    console.error("[crearCuenta] insert:", error.message);
    return { ok: false, error: "No se pudo crear la cuenta." };
  }

  revalidatePath("/cuentas");
  revalidatePath("/dashboard");
  revalidatePath("/transacciones");
  return { ok: true, id: data.id };
}

/**
 * Conciliación general de cuenta (doc 5.8.3): registra el saldo real que el
 * usuario digitó al comparar contra su banco y cuándo. `cuentas.saldo_actual`
 * (el caché mantenido por el trigger de movimientos) nunca se toca aquí --
 * si hay diferencia, se registra un movimiento de ajuste aparte
 * (ver `ConciliarCuentaDialog`); esto solo dejar constancia de la última
 * conciliación, sin importar si hizo falta un ajuste o la cuenta ya cuadraba.
 */
export async function actualizarConciliacionCuentaAction(
  cuentaId: string,
  saldoReal: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  const supabase = await createClient();
  const { data: cuenta } = await supabase
    .from("cuentas")
    .select("id,moneda:monedas(codigo_iso)")
    .eq("id", cuentaId)
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .maybeSingle<{ id: string; moneda: { codigo_iso: string } | null }>();
  if (!cuenta) return { ok: false, error: "Cuenta no encontrada." };

  let saldoNumeric: string;
  try {
    const codigo = (cuenta.moneda?.codigo_iso as CodigoMoneda) ?? "DOP";
    saldoNumeric = dineroToNumericString(parseMontoInput(saldoReal, codigo));
  } catch {
    return { ok: false, error: "Saldo inválido." };
  }

  const { error } = await supabase
    .from("cuentas")
    .update({
      saldo_conciliado_manual: saldoNumeric,
      fecha_ultima_conciliacion: new Date().toISOString(),
    })
    .eq("id", cuentaId);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/cuentas");
  revalidatePath("/transacciones");
  return { ok: true };
}
