"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getEspacioId } from "./espacio";
import {
  calcularFechaTurno,
  calcularFechaFin,
  calcularMontoPozo,
  calcularSaldoNeto,
  type FrecuenciaSAN,
} from "@/lib/san";
import { numericStringToDinero, dineroToNumericString, parseMontoInput } from "@/lib/money";

export interface SanItem {
  id: string;
  nombre: string;
  monto_cuota: string;
  periodicidad: FrecuenciaSAN;
  numero_participantes: number;
  mi_turno_numero: number;
  cuenta_para_cuotas_id: string | null;
  estado: string;
  cuotas_pagadas: number;
  pozo_cobrado: boolean;
  pozo_cobrado_fecha: string | null;
  fecha_inicio: string;
  fecha_turno_cobro: string;
  fecha_fin_estimada: string;
  monto_pozo: string;
  saldo_neto: string;
}

export async function getSanesByEspacio(): Promise<SanItem[]> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return [];

  const { data, error } = await supabase
    .from("sanes")
    .select(
      "id,nombre,monto_cuota::text,periodicidad,numero_participantes,mi_turno_numero,cuenta_para_cuotas_id,estado,created_at"
    )
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .order("created_at", { ascending: false });

  if (error || !data) return [];

  // Conteo de cuotas pagadas / pozo cobrado por san_id desde movimientos. El
  // pago de cuota es un "gasto" (sale a un pozo externo, no es transferencia
  // entre cuentas propias -- por eso no puede ser transferencia_interna, el
  // CHECK de la tabla exige origen Y destino propios y distintos para ese tipo).
  const sanIds = data.map((s) => s.id);
  const { data: movs, error: movsError } = await supabase
    .from("movimientos")
    .select("san_id,tipo")
    .in("san_id", sanIds)
    .eq("estado", "activo");

  if (movsError) {
    console.error("[getSanesByEspacio] conteo de movimientos:", movsError.message);
  }

  const conteos: Record<string, { cuotas: number; pozo: boolean }> = {};
  for (const m of movs ?? []) {
    if (!m.san_id) continue;
    if (!conteos[m.san_id]) conteos[m.san_id] = { cuotas: 0, pozo: false };
    if (m.tipo === "gasto") conteos[m.san_id].cuotas += 1;
    if (m.tipo === "ingreso") conteos[m.san_id].pozo = true;
  }

  return data.map((s) => {
    const fechaInicio = new Date(s.created_at || Date.now());
    const cuotaD = numericStringToDinero(s.monto_cuota, "DOP");
    const pozoD = calcularMontoPozo(cuotaD, s.numero_participantes);
    const cuotasPagadas = conteos[s.id]?.cuotas ?? 0;
    const pozoCobrado = conteos[s.id]?.pozo ?? false;
    const saldoNetoD = calcularSaldoNeto(
      cuotasPagadas,
      cuotaD,
      pozoCobrado,
      pozoD,
      "DOP"
    );

    const turnoFecha = calcularFechaTurno(
      fechaInicio,
      s.mi_turno_numero,
      s.periodicidad as FrecuenciaSAN
    );
    const finFecha = calcularFechaFin(
      fechaInicio,
      s.numero_participantes,
      s.periodicidad as FrecuenciaSAN
    );

    return {
      id: s.id,
      nombre: s.nombre,
      monto_cuota: s.monto_cuota,
      periodicidad: s.periodicidad as FrecuenciaSAN,
      numero_participantes: s.numero_participantes,
      mi_turno_numero: s.mi_turno_numero,
      cuenta_para_cuotas_id: s.cuenta_para_cuotas_id,
      estado: s.estado,
      cuotas_pagadas: cuotasPagadas,
      pozo_cobrado: pozoCobrado,
      pozo_cobrado_fecha: pozoCobrado ? new Date().toISOString() : null,
      fecha_inicio: fechaInicio.toISOString().split("T")[0],
      fecha_turno_cobro: turnoFecha.toISOString().split("T")[0],
      fecha_fin_estimada: finFecha.toISOString().split("T")[0],
      monto_pozo: dineroToNumericString(pozoD),
      saldo_neto: dineroToNumericString(saldoNetoD),
    };
  });
}

interface CrearSanPayload {
  nombre: string;
  cuotaMonto: string;
  periodicidad: FrecuenciaSAN;
  numeroParticipantes: number;
  miTurnoNumero: number;
  cuentaOrigenId?: string;
}

export async function crearSanAction(payload: CrearSanPayload) {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { error: "Sin espacio activo" };

  let montoCuotaNumeric: string;
  try {
    montoCuotaNumeric = dineroToNumericString(parseMontoInput(payload.cuotaMonto, "DOP"));
  } catch {
    return { error: "Monto de cuota inválido." };
  }

  const { data, error } = await supabase
    .from("sanes")
    .insert({
      espacio_id: espacioId,
      nombre: payload.nombre,
      monto_cuota: montoCuotaNumeric,
      periodicidad: payload.periodicidad,
      numero_participantes: payload.numeroParticipantes,
      mi_turno_numero: payload.miTurnoNumero,
      cuenta_para_cuotas_id: payload.cuentaOrigenId || null,
    })
    .select("id")
    .single();

  if (error) return { error: error.message };
  revalidatePath("/san");
  return { id: data.id };
}

/**
 * Registra el pago de una cuota de SAN. Es un "gasto" (el dinero sale hacia el
 * pozo compartido, no entre dos cuentas propias) -- por eso no puede ser
 * transferencia_interna, cuyo CHECK exige origen y destino propios distintos.
 */
export async function registrarCuotaSanAction(
  sanId: string,
  cuentaOrigenId: string,
  montoCuota: string
) {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { error: "Sin espacio activo" };

  let montoNumeric: string;
  try {
    montoNumeric = dineroToNumericString(parseMontoInput(montoCuota, "DOP"));
  } catch {
    return { error: "Monto inválido." };
  }

  const { error } = await supabase.from("movimientos").insert({
    espacio_id: espacioId,
    cuenta_origen_id: cuentaOrigenId,
    tipo: "gasto",
    monto: montoNumeric,
    descripcion: "Pago de cuota de SAN",
    san_id: sanId,
    fecha: new Date().toISOString(),
  });

  if (error) return { error: error.message };
  revalidatePath("/san");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function registrarCobroPozoSanAction(
  sanId: string,
  cuentaDestinoId: string,
  montoPozo: string
) {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { error: "Sin espacio activo" };

  let montoNumeric: string;
  try {
    montoNumeric = dineroToNumericString(parseMontoInput(montoPozo, "DOP"));
  } catch {
    return { error: "Monto inválido." };
  }

  const { error } = await supabase.from("movimientos").insert({
    espacio_id: espacioId,
    cuenta_destino_id: cuentaDestinoId,
    tipo: "ingreso",
    monto: montoNumeric,
    descripcion: "Cobro de pozo de SAN",
    san_id: sanId,
    fecha: new Date().toISOString(),
  });

  if (error) return { error: error.message };
  revalidatePath("/san");
  revalidatePath("/dashboard");
  return { ok: true };
}
