"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getEspacioId } from "./espacio";
import { getResumenMes, getPatrimonioReal, rangoMes } from "./resumen";
import { getDeudas } from "./deudas";
import { getCuentas } from "./cuentas";
import { getPromedioAcumulado } from "./kpi";
import { numericStringToDinero, sumarMontos, restarMontos, dineroToNumericString } from "@/lib/money";
import type { CodigoMoneda } from "@/lib/format";
import {
  periodoMensual,
  validarPeriodoCierre,
  decidirEjecucionCierre,
  calcularSnapshotCierre,
  calcularKpisCierre,
  type KpiSnapshotItem,
} from "@/lib/cierre";

// ── Lectura de históricos ────────────────────────────────────────────────

export interface CierreHistorico {
  id: string;
  fechaFin: string;
  patrimonioNeto: string;
  activosTotal: string;
  pasivosTotal: string;
  balanceMes: string | null;
  scoreSalud: number | null;
}

/** Cierres mensuales ya ejecutados, con su snapshot de patrimonio y KPIs. */
export async function getCierresHistoricos(): Promise<CierreHistorico[]> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return [];

  const { data, error } = await supabase
    .from("periodos_cierre")
    .select(
      "id,fecha_fin,patrimonio_snapshots(total_activos::text,total_pasivos::text,patrimonio_neto::text),kpi_valores_snapshot(kpi_codigo,valor::text)",
    )
    .eq("espacio_id", espacioId)
    .eq("estado_cierre", "cerrado")
    .eq("estado", "activo")
    .order("fecha_fin", { ascending: true });

  if (error || !data) return [];

  type Fila = {
    id: string;
    fecha_fin: string;
    patrimonio_snapshots: { total_activos: string; total_pasivos: string; patrimonio_neto: string }[];
    kpi_valores_snapshot: { kpi_codigo: string; valor: string }[];
  };

  return (data as unknown as Fila[]).map((f) => {
    const snap = f.patrimonio_snapshots[0] as
      | { total_activos: string; total_pasivos: string; patrimonio_neto: string }
      | undefined;
    const balance = f.kpi_valores_snapshot.find((k) => k.kpi_codigo === "balance_mes")?.valor ?? null;
    const score = f.kpi_valores_snapshot.find((k) => k.kpi_codigo === "score_salud")?.valor ?? null;
    return {
      id: f.id,
      fechaFin: f.fecha_fin,
      patrimonioNeto: snap?.patrimonio_neto ?? "0.00",
      activosTotal: snap?.total_activos ?? "0.00",
      pasivosTotal: snap?.total_pasivos ?? "0.00",
      balanceMes: balance,
      scoreSalud: score ? Math.round(Number(score)) : null,
    };
  });
}

// ── Construcción de datos del cierre (compartida entre preview y ejecución) ──

interface PeriodoExistenteDB {
  id: string;
  estado_cierre: "abierto" | "cerrado";
}

export interface DatosCierre {
  ok: true;
  fechaInicio: string;
  fechaFin: string;
  periodoExistenteId: string | null;
  resumenMes: { ingresos: string; gastos: string; flujo: string };
  patrimonio: { neto: string; activos: string; pasivos: string; detalle: unknown };
  kpis: KpiSnapshotItem[];
  advertencias: string[];
}

export interface DatosCierreError {
  ok: false;
  error: string;
}

async function getFondoEmergenciaDisponible(moneda: CodigoMoneda = "DOP"): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("objetivos_ahorro")
    .select("bolsillo:cuentas!objetivos_ahorro_bolsillo_cuenta_id_fkey(saldo_actual::text)")
    .eq("tipo", "fondo_emergencia")
    .eq("estado", "activo");

  if (error || !data) return "0.00";
  type Fila = { bolsillo: { saldo_actual: string } | null };
  const montos = (data as unknown as Fila[])
    .map((f) => f.bolsillo?.saldo_actual)
    .filter((v): v is string => !!v);

  return montos.length ? dineroToNumericString(sumarMontos(montos.map((m) => numericStringToDinero(m, moneda)))) : "0.00";
}

async function getCuotasMensualesTotal(moneda: CodigoMoneda = "DOP"): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("deudas")
    .select("cuota_fija::text")
    .eq("estado", "activo")
    .not("cuota_fija", "is", null);

  if (error || !data) return "0.00";
  const montos = (data as unknown as { cuota_fija: string }[]).map((d) => d.cuota_fija);
  return montos.length ? dineroToNumericString(sumarMontos(montos.map((m) => numericStringToDinero(m, moneda)))) : "0.00";
}

async function getConciliacionPendienteCount(anio: number, mes: number): Promise<number> {
  const supabase = await createClient();
  const { desde, hasta } = rangoMes(anio, mes);
  const { count } = await supabase
    .from("movimientos")
    .select("id", { count: "exact", head: true })
    .eq("estado", "activo")
    .eq("conciliado", false)
    .gte("fecha", desde)
    .lt("fecha", hasta);
  return count ?? 0;
}

/**
 * Reúne todo lo que necesita el cierre mensual (§5.19: conciliación, snapshot
 * de patrimonio/KPIs/saldos) reutilizando las mismas queries/funciones que ya
 * calculan estos valores en vivo (`resumen.ts`, `kpi.ts`, `cierre.ts`) — sin
 * lógica de cálculo paralela. No escribe nada; sirve tanto para la
 * previsualización como para la ejecución real.
 */
async function construirDatosCierre(anio: number, mes: number): Promise<DatosCierre | DatosCierreError> {
  const validacion = validarPeriodoCierre(anio, mes);
  if (!validacion.valido) return { ok: false, error: validacion.motivo! };

  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "Sin espacio activo" };

  const { fechaInicio, fechaFin } = periodoMensual(anio, mes);
  const supabase = await createClient();

  const { data: periodoExistente } = await supabase
    .from("periodos_cierre")
    .select("id,estado_cierre")
    .eq("espacio_id", espacioId)
    .eq("fecha_inicio", fechaInicio)
    .eq("fecha_fin", fechaFin)
    .maybeSingle();

  const decision = decidirEjecucionCierre(
    (periodoExistente as PeriodoExistenteDB | null) && {
      estadoCierre: (periodoExistente as PeriodoExistenteDB).estado_cierre,
    },
  );
  if (!decision.puedeEjecutar) return { ok: false, error: decision.motivo! };

  const [resumen, patrimonio, deudas, cuentas, promedios, fondoEmergenciaStr, cuotasMensualesStr, conciliacionPendiente] =
    await Promise.all([
      getResumenMes(anio, mes),
      getPatrimonioReal(),
      getDeudas(),
      getCuentas(),
      getPromedioAcumulado(),
      getFondoEmergenciaDisponible(),
      getCuotasMensualesTotal(),
      getConciliacionPendienteCount(anio, mes),
    ]);

  const deudasMontos = deudas.map((d) => numericStringToDinero(d.saldo_actual, "DOP"));
  const totalDeudaStr = deudasMontos.length ? dineroToNumericString(sumarMontos(deudasMontos)) : "0.00";

  const saldos = cuentas.filter((c) => !c.cuenta_padre_id).map((c) => numericStringToDinero(c.saldo_actual, "DOP"));
  const saldoTotalCuentasStr = saldos.length ? dineroToNumericString(sumarMontos(saldos)) : "0.00";

  const ingresosD = numericStringToDinero(resumen.ingresos, "DOP");
  const gastosD = numericStringToDinero(resumen.gastos, "DOP");
  const patrimonioNetoD = numericStringToDinero(patrimonio.neto, "DOP");
  const activosD = numericStringToDinero(patrimonio.activos, "DOP");
  const pasivosD = numericStringToDinero(patrimonio.pasivos, "DOP");
  const flujoNetoD = restarMontos(ingresosD, gastosD);

  const snapshot = calcularSnapshotCierre({
    patrimonioNeto: patrimonioNetoD,
    activosTotal: activosD,
    pasivosTotal: pasivosD,
    ingresosMes: ingresosD,
    gastosMes: gastosD,
  });

  const gastoMensualBase = Number(promedios.promedioGastosMensual) || Number(resumen.gastos) || 0;

  const kpis = calcularKpisCierre({
    flujoNetoMes: flujoNetoD,
    patrimonioNeto: patrimonioNetoD,
    ingresosMes: Number(resumen.ingresos),
    gastosMes: Number(resumen.gastos),
    cuotasMensuales: Number(cuotasMensualesStr),
    fondoEmergenciaDisponible: Number(fondoEmergenciaStr),
    gastoMensualBase,
    scoreInputs: {
      ingresosMes: Number(resumen.ingresos),
      gastosMes: Number(resumen.gastos),
      flujoMes: Number(resumen.flujo),
      hormigaMes: Number(resumen.hormiga),
      totalDeuda: Number(totalDeudaStr),
      saldoTotalCuentas: Number(saldoTotalCuentasStr),
      promedioIngresosMensual: Number(promedios.promedioIngresosMensual),
      promedioGastosMensual: Number(promedios.promedioGastosMensual),
      mesesConDatos: promedios.mesesConDatos,
    },
  });

  const advertencias: string[] = [];
  if (conciliacionPendiente > 0) {
    advertencias.push(
      `${conciliacionPendiente} movimiento(s) de este periodo aún no están conciliados.`,
    );
  }
  advertencias.push(
    "El checklist Kakeibo se omite: esa vista todavía no existe en el producto.",
  );

  return {
    ok: true,
    fechaInicio,
    fechaFin,
    periodoExistenteId: (periodoExistente as PeriodoExistenteDB | null)?.id ?? null,
    resumenMes: { ingresos: snapshot.ingresosMes, gastos: snapshot.gastosMes, flujo: snapshot.flujoNetoMes },
    patrimonio: {
      neto: snapshot.patrimonioNeto,
      activos: snapshot.activosTotal,
      pasivos: snapshot.pasivosTotal,
      detalle: patrimonio.detalle,
    },
    kpis,
    advertencias,
  };
}

/** Previsualización de lo que el cierre va a guardar — no escribe nada. */
export async function previsualizarCierreAction(
  anio: number,
  mes: number,
): Promise<DatosCierre | DatosCierreError> {
  return construirDatosCierre(anio, mes);
}

// ── Ejecución ─────────────────────────────────────────────────────────────

export async function ejecutarCierreAction(
  anio: number,
  mes: number,
): Promise<{ ok: true; cierreId: string; advertencias: string[] } | { ok: false; error: string }> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "Sin espacio activo" };

  const datos = await construirDatosCierre(anio, mes);
  if (!datos.ok) return { ok: false, error: datos.error };

  // 1. Asegurar la fila del periodo (sin marcarlo cerrado todavía): si el
  // snapshot o los KPIs fallan, el periodo se queda 'abierto' -- nunca
  // 'cerrado' sin datos que lo respalden.
  let periodoId = datos.periodoExistenteId;
  if (!periodoId) {
    const { data: nuevoPeriodo, error: errPeriodo } = await supabase
      .from("periodos_cierre")
      .insert({
        espacio_id: espacioId,
        fecha_inicio: datos.fechaInicio,
        fecha_fin: datos.fechaFin,
        tipo: "mensual",
        estado_cierre: "abierto",
      })
      .select("id")
      .single();
    if (errPeriodo || !nuevoPeriodo) return { ok: false, error: errPeriodo?.message ?? "No se pudo crear el periodo de cierre." };
    periodoId = nuevoPeriodo.id as string;
  }
  if (!periodoId) return { ok: false, error: "No se pudo determinar el periodo de cierre." };

  // 2. Snapshot de patrimonio (§5.10.2) — inmutable, solo INSERT.
  const { error: errSnapshot } = await supabase.from("patrimonio_snapshots").insert({
    espacio_id: espacioId,
    fecha_corte: datos.fechaFin,
    total_activos: datos.patrimonio.activos,
    total_pasivos: datos.patrimonio.pasivos,
    detalle: datos.patrimonio.detalle,
    cierre_mensual_id: periodoId,
  });
  if (errSnapshot) {
    if (errSnapshot.code === "23505") {
      return {
        ok: false,
        error: "Ya existe un snapshot de patrimonio para este periodo. Regenerar el snapshot de un periodo reabierto no está soportado todavía.",
      };
    }
    return { ok: false, error: errSnapshot.message };
  }

  // 3. Valores de KPI (§5.11) — inmutables, solo INSERT.
  const { error: errKpis } = await supabase.from("kpi_valores_snapshot").insert(
    datos.kpis.map((k) => ({
      espacio_id: espacioId,
      kpi_codigo: k.kpiCodigo,
      cierre_mensual_id: periodoId,
      valor: k.valor,
      semaforo_resultante: k.semaforo,
    })),
  );
  if (errKpis) {
    if (errKpis.code === "23505") {
      return {
        ok: false,
        error: "Ya existen valores de KPI guardados para este periodo. Regenerar un periodo reabierto no está soportado todavía.",
      };
    }
    return { ok: false, error: errKpis.message };
  }

  // 4. Marcar el periodo como cerrado -- último paso, solo si 2 y 3 ya están guardados.
  const { error: errCierre } = await supabase
    .from("periodos_cierre")
    .update({ estado_cierre: "cerrado", fecha_cierre: new Date().toISOString() })
    .eq("id", periodoId);
  if (errCierre) return { ok: false, error: errCierre.message };

  revalidatePath("/patrimonio");
  revalidatePath("/flujo");
  revalidatePath("/dashboard");

  return { ok: true, cierreId: periodoId, advertencias: datos.advertencias };
}
