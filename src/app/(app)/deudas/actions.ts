"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getEspacioId } from "@/lib/queries/espacio";
import { parseMontoInput, dineroToNumericString } from "@/lib/money";
import { generarTablaAmortizacion } from "@/lib/amortizacion";
import type { CodigoMoneda } from "@/lib/format";

const TIPOS_DEUDA = [
  "prestamo_personal",
  "prestamo_vehicular",
  "hipoteca",
  "prestamo_informal",
  "servicios",
] as const;

const deudaSchema = z.object({
  tipo: z.enum(TIPOS_DEUDA),
  nombre: z.string().min(1, "Ingresa un nombre").max(80),
  entidadAcreedora: z.string().max(80).optional(),
  montoPrincipal: z.string().min(1, "Ingresa el monto principal"),
  tasaValor: z.string().optional(),
  tasaTipo: z.enum(["nominal", "efectiva"]).optional(),
  tasaCapitalizacion: z.enum(["mensual", "trimestral", "semestral", "anual"]).optional(),
  sistemaAmortizacion: z.enum(["frances", "aleman", "americano"]).optional(),
  plazoMeses: z.coerce.number().int().positive().optional(),
  fechaInicio: z.string().optional(),
  diaPago: z.coerce.number().int().min(1).max(31).optional(),
});

export type CrearDeudaResult = { ok: true; id: string } | { ok: false; error: string };

async function obtenerMonedaEspacio(supabase: Awaited<ReturnType<typeof createClient>>, espacioId: string) {
  const { data: esp } = await supabase.from("espacios").select("moneda_base_id").eq("id", espacioId).maybeSingle();
  if (!esp?.moneda_base_id) return null;
  const { data: monedaRow } = await supabase.from("monedas").select("id, codigo_iso").eq("id", esp.moneda_base_id).maybeSingle();
  return monedaRow ? { id: monedaRow.id as string, codigo: monedaRow.codigo_iso as CodigoMoneda } : null;
}

/**
 * Crea una deuda (cualquier tipo salvo tarjeta de crédito, que tiene su
 * propio flujo en crearTarjeta). Si se especifica sistema de amortización +
 * plazo, autogenera la tabla completa (§5.4.3) en deuda_amortizacion_versiones
 * + deuda_amortizacion_cuotas. Préstamo informal / deuda de servicios pueden
 * omitir tasa y sistema -- son "solo saldo y notas" (§5.4.1).
 */
export async function crearDeuda(input: unknown): Promise<CrearDeudaResult> {
  const parsed = deudaSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }
  const d = parsed.data;

  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  const supabase = await createClient();
  const moneda = await obtenerMonedaEspacio(supabase, espacioId);
  if (!moneda) return { ok: false, error: "No se pudo determinar la moneda del espacio." };

  let montoPrincipalStr: string;
  try {
    montoPrincipalStr = dineroToNumericString(parseMontoInput(d.montoPrincipal, moneda.codigo));
  } catch {
    return { ok: false, error: "Monto principal inválido." };
  }

  const fila: Record<string, unknown> = {
    espacio_id: espacioId,
    tipo: d.tipo,
    nombre: d.nombre,
    entidad_acreedora: d.entidadAcreedora || null,
    monto_principal_original: montoPrincipalStr,
    moneda_id: moneda.id,
    dia_pago: d.diaPago ?? null,
  };
  if (d.tasaValor) {
    fila.tasa_valor = d.tasaValor;
    fila.tasa_tipo = d.tasaTipo ?? "nominal";
    fila.tasa_capitalizacion = d.tasaCapitalizacion ?? "mensual";
  }
  if (d.sistemaAmortizacion && d.plazoMeses) {
    fila.sistema_amortizacion = d.sistemaAmortizacion;
    fila.plazo_meses = d.plazoMeses;
  }

  const { data: deudaCreada, error: eDeuda } = await supabase.from("deudas").insert(fila).select("id").single();
  if (eDeuda) {
    console.error("[crearDeuda] insert deuda:", eDeuda.message);
    return { ok: false, error: "No se pudo crear la deuda." };
  }
  const deudaId = deudaCreada.id as string;

  if (d.sistemaAmortizacion && d.plazoMeses) {
    const tasaValorNum = d.tasaValor ? Number(d.tasaValor) : 0;
    const tabla = generarTablaAmortizacion(
      d.sistemaAmortizacion,
      montoPrincipalStr,
      tasaValorNum,
      d.tasaTipo ?? "nominal",
      d.tasaCapitalizacion ?? "mensual",
      d.plazoMeses,
      moneda.codigo,
    );

    const { data: version, error: eVersion } = await supabase
      .from("deuda_amortizacion_versiones")
      .insert({ deuda_id: deudaId, motivo_generacion: "inicial", vigente: true })
      .select("id")
      .single();

    if (eVersion) {
      // La deuda ya existe; la tabla se puede regenerar después desde el
      // detalle de la deuda si esto falla -- no revertimos la deuda por un
      // fallo en la tabla de amortización, que es un dato derivado.
      console.error("[crearDeuda] insert version amortizacion:", eVersion.message);
    } else {
      const fechaInicio = d.fechaInicio ? new Date(d.fechaInicio) : new Date();
      const cuotas = tabla.filas.map((f) => {
        const fechaVencimiento = new Date(fechaInicio);
        fechaVencimiento.setMonth(fechaVencimiento.getMonth() + f.numeroCuota);
        return {
          version_id: version.id,
          numero_cuota: f.numeroCuota,
          fecha_vencimiento: fechaVencimiento.toISOString().split("T")[0],
          cuota: f.cuota,
          interes: f.interes,
          capital: f.capital,
          saldo: f.saldo,
        };
      });

      const { error: eCuotas } = await supabase.from("deuda_amortizacion_cuotas").insert(cuotas);
      if (eCuotas) {
        console.error("[crearDeuda] insert cuotas amortizacion:", eCuotas.message);
      }
    }
  }

  revalidatePath("/deudas");
  revalidatePath("/dashboard");
  revalidatePath("/patrimonio");
  return { ok: true, id: deudaId };
}

const tarjetaSchema = z.object({
  emisor: z.string().min(1, "Ingresa el emisor").max(60),
  alias: z.string().max(60).optional(),
  red: z.enum(["visa", "mastercard", "amex", "otro"]).optional(),
  limiteCredito: z.string().min(1, "Ingresa el límite de crédito"),
  diaCorte: z.coerce.number().int().min(1).max(31),
  diaPago: z.coerce.number().int().min(1).max(31),
  saldoInicial: z.string().optional(),
  formulaMinimoPctCapital: z.string().optional(),
  formulaMinimoCargoFijo: z.string().optional(),
  formulaMinimoIncluyeInteres: z.boolean().optional(),
});

export type CrearTarjetaResult = { ok: true; id: string } | { ok: false; error: string };

/**
 * Crea una tarjeta de crédito: una fila en `deudas` (tipo=tarjeta_credito,
 * el saldo revolvente vive ahí) + una fila en `tarjetas_credito` (los datos
 * propios del plástico: emisor, límite, ciclo). Antes de esta acción no
 * existía NINGÚN camino para crear una tarjeta -- la capa de triggers
 * (saldo, utilización) ya estaba probada en vivo, solo faltaba esto.
 */
export async function crearTarjeta(input: unknown): Promise<CrearTarjetaResult> {
  const parsed = tarjetaSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }
  const d = parsed.data;

  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  const supabase = await createClient();
  const moneda = await obtenerMonedaEspacio(supabase, espacioId);
  if (!moneda) return { ok: false, error: "No se pudo determinar la moneda del espacio." };

  let limiteStr: string;
  let saldoInicialStr = "0.00";
  try {
    limiteStr = dineroToNumericString(parseMontoInput(d.limiteCredito, moneda.codigo));
    if (d.saldoInicial) {
      saldoInicialStr = dineroToNumericString(parseMontoInput(d.saldoInicial, moneda.codigo));
    }
  } catch {
    return { ok: false, error: "Límite de crédito o saldo inicial inválido." };
  }

  const { data: deudaCreada, error: eDeuda } = await supabase
    .from("deudas")
    .insert({
      espacio_id: espacioId,
      tipo: "tarjeta_credito",
      nombre: d.alias || d.emisor,
      entidad_acreedora: d.emisor,
      // deudas_monto_principal_original_check exige > 0 -- una tarjeta nueva
      // arranca en $0 de saldo real, así que "principal original" no puede
      // ser el saldo. Para una línea revolvente, el límite de crédito es el
      // equivalente semántico correcto (el monto que la deuda podría llegar
      // a representar); el saldo real y actual es saldo_actual, aparte.
      monto_principal_original: limiteStr,
      saldo_actual: saldoInicialStr,
      moneda_id: moneda.id,
      dia_pago: d.diaPago,
    })
    .select("id")
    .single();

  if (eDeuda) {
    console.error("[crearTarjeta] insert deuda:", eDeuda.message);
    return { ok: false, error: "No se pudo crear la tarjeta." };
  }
  const deudaId = deudaCreada.id as string;

  const { data: tarjetaCreada, error: eTarjeta } = await supabase
    .from("tarjetas_credito")
    .insert({
      espacio_id: espacioId,
      deuda_id: deudaId,
      emisor: d.emisor,
      alias: d.alias || null,
      red: d.red ?? null,
      limite_credito: limiteStr,
      dia_corte: d.diaCorte,
      dia_pago: d.diaPago,
      formula_minimo_pct_capital: d.formulaMinimoPctCapital ?? "0",
      formula_minimo_cargo_fijo: d.formulaMinimoCargoFijo
        ? dineroToNumericString(parseMontoInput(d.formulaMinimoCargoFijo, moneda.codigo))
        : "0",
      formula_minimo_incluye_interes: d.formulaMinimoIncluyeInteres ?? true,
    })
    .select("id")
    .single();

  if (eTarjeta) {
    // Compensar sin romper la regla de soft-delete universal: la deuda
    // "cascarón" se anula (nunca DELETE físico) si la tarjeta que la
    // completa no se pudo crear en el mismo flujo. getDeudas() filtra por
    // estado='activo', así que no aparece en ninguna pantalla.
    await supabase
      .from("deudas")
      .update({
        estado: "anulado",
        fecha_estado: new Date().toISOString(),
        motivo_estado: `Rollback automático: fallo al crear la tarjeta asociada (${eTarjeta.message})`,
      })
      .eq("id", deudaId);
    console.error("[crearTarjeta] insert tarjeta:", eTarjeta.message);
    return { ok: false, error: "No se pudo crear la tarjeta." };
  }

  revalidatePath("/deudas");
  revalidatePath("/dashboard");
  revalidatePath("/patrimonio");
  revalidatePath("/transacciones");
  return { ok: true, id: tarjetaCreada.id as string };
}
