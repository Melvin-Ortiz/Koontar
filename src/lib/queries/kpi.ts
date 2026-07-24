import { createClient } from "@/lib/supabase/server";
import { getEspacioId } from "./espacio";
import type { CodigoMoneda } from "@/lib/format";
import {
  numericStringToDinero,
  sumarMontos,
  ceroMonto,
  dineroToNumericString,
} from "@/lib/money";

export interface ResumenMensualHistorico {
  mes: string; // "2026-07" — YYYY-MM
  ingresos: string; // numeric string
  gastos: string;
}

export interface PromedioAcumulado {
  /** Meses distintos que tienen al menos un movimiento */
  mesesConDatos: number;
  /** Promedio simple de ingresos por mes (suma / meses) */
  promedioIngresosMensual: string;
  /** Promedio simple de gastos por mes (suma / meses) */
  promedioGastosMensual: string;
  /** Serie por mes para el denominador de KPIs (orden cronológico) */
  serie: ResumenMensualHistorico[];
}

/**
 * Obtiene el historial mensual de ingresos y gastos desde la primera
 * transacción del espacio hasta hoy. Con ese historial calcula promedios
 * reales sobre los meses con datos — sin suponer 12 meses fijos.
 *
 * Conforme pasen los meses (o quincenas con actividad) el denominador crece
 * automáticamente y se vuelve más representativo.
 */
export async function getPromedioAcumulado(
  moneda: CodigoMoneda = "DOP",
): Promise<PromedioAcumulado> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("movimientos")
    .select("tipo,monto::text,fecha")
    .eq("estado", "activo")
    .order("fecha", { ascending: true });

  if (error) {
    console.error("getPromedioAcumulado:", error.message);
    return {
      mesesConDatos: 0,
      promedioIngresosMensual: "0.00",
      promedioGastosMensual: "0.00",
      serie: [],
    };
  }

  type Fila = { tipo: string; monto: string; fecha: string };
  const filas = (data ?? []) as Fila[];

  if (filas.length === 0) {
    return {
      mesesConDatos: 0,
      promedioIngresosMensual: "0.00",
      promedioGastosMensual: "0.00",
      serie: [],
    };
  }

  // Agrupar por "YYYY-MM"
  const porMes = new Map<
    string,
    { ingresos: string[]; gastos: string[] }
  >();

  for (const f of filas) {
    const clave = f.fecha.slice(0, 7); // "2026-07"
    if (!porMes.has(clave)) {
      porMes.set(clave, { ingresos: [], gastos: [] });
    }
    const grupo = porMes.get(clave)!;
    if (f.tipo === "ingreso") grupo.ingresos.push(f.monto);
    else if (f.tipo === "gasto") grupo.gastos.push(f.monto);
  }

  const d = (arr: string[]) =>
    arr.length
      ? dineroToNumericString(
          sumarMontos(arr.map((m) => numericStringToDinero(m, moneda))),
        )
      : "0.00";

  const serie: ResumenMensualHistorico[] = [...porMes.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mes, g]) => ({
      mes,
      ingresos: d(g.ingresos),
      gastos: d(g.gastos),
    }));

  const mesesConDatos = serie.length;

  const totalIngresosD =
    mesesConDatos > 0
      ? sumarMontos(
          serie.map((s) => numericStringToDinero(s.ingresos, moneda)),
        )
      : ceroMonto(moneda);

  const totalGastosD =
    mesesConDatos > 0
      ? sumarMontos(
          serie.map((s) => numericStringToDinero(s.gastos, moneda)),
        )
      : ceroMonto(moneda);

  const numIng = Number(dineroToNumericString(totalIngresosD));
  const numGas = Number(dineroToNumericString(totalGastosD));

  const promIngStr = mesesConDatos > 0 ? (numIng / mesesConDatos).toFixed(2) : "0.00";
  const promGasStr = mesesConDatos > 0 ? (numGas / mesesConDatos).toFixed(2) : "0.00";

  return {
    mesesConDatos,
    promedioIngresosMensual: promIngStr,
    promedioGastosMensual: promGasStr,
    serie,
  };
}

/**
 * Score de salud del último cierre mensual guardado (kpi_valores_snapshot,
 * §5.19) -- fuente real para `deltaVsMesAnterior` en `calcularScoreSalud`
 * (lib/kpi.ts). Antes de esto quedaba hardcodeado a 0: el score en vivo
 * nunca se comparaba contra nada. null si el espacio todavía no tiene ningún
 * cierre (el badge de tendencia simplemente no se muestra en ese caso).
 */
export async function getScoreSaludUltimoCierre(): Promise<number | null> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return null;

  const { data } = await supabase
    .from("kpi_valores_snapshot")
    .select("valor::text")
    .eq("espacio_id", espacioId)
    .eq("kpi_codigo", "score_salud")
    .eq("estado", "activo")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return data ? Number(data.valor) : null;
}
