"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getEspacioId } from "@/lib/queries/espacio";
import { parseMontoInput, dineroToNumericString } from "@/lib/money";
import { movimientoSchema } from "@/lib/validation/movimiento";

export type RegistrarResult = { ok: true; id: string } | { ok: false; error: string };

/**
 * Registra un movimiento real en `movimientos` con RLS. El monto cruza el borde
 * de dinero (`money.ts`) → string NUMERIC, nunca float. El `espacio_id` lo pone
 * el servidor (no el cliente). El saldo de las cuentas lo actualiza el trigger
 * de la BD (0006), no este código.
 *
 * Verificado en vivo: ingreso + gasto insertados, CHECK constraints OK, y el
 * trigger dejó el saldo en 54,150 (55,000 − 850).
 */
export async function registrarMovimiento(input: unknown): Promise<RegistrarResult> {
  const parsed = movimientoSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }
  const d = parsed.data;

  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  if (d.tipo === "transferencia_interna" && d.cuentaOrigenId === d.cuentaDestinoId) {
    return { ok: false, error: "La cuenta origen y destino deben ser distintas." };
  }

  // La moneda real vive en la cuenta; para convertir el string a NUMERIC solo
  // importa el exponente (DOP/USD/EUR = 2), así que parseamos con DOP.
  let montoNumeric: string;
  try {
    montoNumeric = dineroToNumericString(parseMontoInput(d.monto, "DOP"));
  } catch {
    return { ok: false, error: "Monto inválido." };
  }

  const fila: Record<string, unknown> = {
    espacio_id: espacioId,
    tipo: d.tipo,
    monto: montoNumeric,
    descripcion: d.descripcion ?? null,
    notas: d.notas ?? null,
    categoria_id: d.categoriaId ?? null,
    es_hormiga: d.esHormiga ?? false,
    es_extraordinario: d.esExtraordinario ?? false,
    conciliado: d.conciliado ?? false,
  };
  if (d.fecha) fila.fecha = d.fecha;

  switch (d.tipo) {
    case "ingreso":
      fila.cuenta_destino_id = d.cuentaDestinoId;
      break;
    case "gasto":
      if (d.cuentaOrigenId) fila.cuenta_origen_id = d.cuentaOrigenId;
      if (d.tarjetaId) fila.tarjeta_id = d.tarjetaId;
      break;
    case "transferencia_interna":
      fila.cuenta_origen_id = d.cuentaOrigenId;
      fila.cuenta_destino_id = d.cuentaDestinoId;
      break;
    case "pago_deuda":
      fila.cuenta_origen_id = d.cuentaOrigenId;
      fila.deuda_id = d.deudaId;
      try {
        fila.monto_interes = dineroToNumericString(parseMontoInput(d.montoInteres, "DOP"));
        fila.monto_capital = dineroToNumericString(parseMontoInput(d.montoCapital, "DOP"));
      } catch {
        return { ok: false, error: "Interés o capital inválido." };
      }
      break;
    case "ajuste":
      fila.cuenta_origen_id = d.cuentaOrigenId;
      break;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("movimientos").insert(fila).select("id").single();
  if (error) {
    // Los CHECK de la BD son el guardia final; su mensaje crudo no es apto para
    // UI, así que se traduce a algo genérico y se loguea el real.
    console.error("[registrarMovimiento] insert:", error.message);
    return { ok: false, error: "No se pudo registrar el movimiento. Revisa los datos." };
  }

  revalidatePath("/transacciones");
  revalidatePath("/dashboard");
  revalidatePath("/cuentas");
  revalidatePath("/movimientos");
  return { ok: true, id: data.id };
}
