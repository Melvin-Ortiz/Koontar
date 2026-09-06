import type { Dinero } from "dinero.js";
import { dineroToNumericString, restarMontos } from "./money";
import {
  calcularDTI,
  calcularCoberturaFondoEmergencia,
  calcularTasaAhorro,
  calcularScoreSalud,
  calcularUtilizacionCredito,
  calcularEjecucionPresupuesto,
  calcularLiquidez,
  calcularEndeudamientoPatrimonial,
  type MontoExacto,
  type KpiInputs,
} from "./kpi";

export type Semaforo = "rojo" | "amarillo" | "verde";

export interface PeriodoMensual {
  fechaInicio: string; // YYYY-MM-DD
  fechaFin: string; // YYYY-MM-DD, último día del mes
}

/** Rango de fechas (solo fecha, sin hora) del mes `mes` (1-12) del año `anio`. */
export function periodoMensual(anio: number, mes: number): PeriodoMensual {
  const pad = (n: number) => String(n).padStart(2, "0");
  const fechaInicio = `${anio}-${pad(mes)}-01`;
  const ultimoDia = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const fechaFin = `${anio}-${pad(mes)}-${pad(ultimoDia)}`;
  return { fechaInicio, fechaFin };
}

export interface ValidacionPeriodo {
  valido: boolean;
  motivo?: string;
}

/**
 * El cierre es de un mes ya completo (§5.19): rechaza el mes en curso y
 * cualquier mes futuro. `ahora` es inyectable para que el test sea
 * determinista sin depender del reloj real.
 */
export function validarPeriodoCierre(
  anio: number,
  mes: number,
  ahora: Date = new Date(),
): ValidacionPeriodo {
  if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
    return { valido: false, motivo: "Mes inválido." };
  }
  const { fechaFin } = periodoMensual(anio, mes);
  const hoyUTC = Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate());
  const finPeriodoUTC = new Date(`${fechaFin}T00:00:00Z`).getTime();
  if (finPeriodoUTC >= hoyUTC) {
    return {
      valido: false,
      motivo: "Solo se puede cerrar un mes que ya terminó por completo.",
    };
  }
  return { valido: true };
}

export interface DecisionCierre {
  puedeEjecutar: boolean;
  motivo?: string;
}

export interface RangoPeriodoCerrado {
  fechaInicio: string; // YYYY-MM-DD
  fechaFin: string; // YYYY-MM-DD
}

/**
 * ¿Una fecha (timestamptz o date, como string ISO) cae dentro de alguno de
 * los periodos ya cerrados del espacio? Reutilizada tanto por las server
 * actions de edición/anulación de movimientos como por la UI de
 * Transacciones para deshabilitar esas acciones — una sola fuente de verdad
 * para "¿este movimiento está en un periodo cerrado?", no dos.
 */
export function estaEnPeriodoCerrado(fechaISO: string, periodosCerrados: RangoPeriodoCerrado[]): boolean {
  const fecha = fechaISO.slice(0, 10); // YYYY-MM-DD, sin hora ni zona
  return periodosCerrados.some((p) => fecha >= p.fechaInicio && fecha <= p.fechaFin);
}

/**
 * Idempotencia (§5.19): cerrar el mismo periodo dos veces no debe duplicar
 * snapshots. Reabrir un periodo cerrado es una acción explícita separada
 * (fricción consciente) — fuera de alcance de esta función, que solo decide
 * si el cierre puede ejecutarse ahora mismo.
 */
export function decidirEjecucionCierre(
  periodoExistente: { estadoCierre: "abierto" | "cerrado" } | null,
): DecisionCierre {
  if (periodoExistente?.estadoCierre === "cerrado") {
    return {
      puedeEjecutar: false,
      motivo: "Este periodo ya fue cerrado. Reábrelo explícitamente para volver a generarlo.",
    };
  }
  return { puedeEjecutar: true };
}

export interface SnapshotPatrimonioInput {
  patrimonioNeto: Dinero<number>;
  activosTotal: Dinero<number>;
  pasivosTotal: Dinero<number>;
  ingresosMes: Dinero<number>;
  gastosMes: Dinero<number>;
}

export interface SnapshotPatrimonioCalculado {
  flujoNetoMes: string;
  patrimonioNeto: string;
  activosTotal: string;
  pasivosTotal: string;
  ingresosMes: string;
  gastosMes: string;
}

/** Función pura: la "foto" de patrimonio y flujo del mes, sin tocar la BD. */
export function calcularSnapshotCierre(input: SnapshotPatrimonioInput): SnapshotPatrimonioCalculado {
  const flujoNeto = restarMontos(input.ingresosMes, input.gastosMes);
  return {
    flujoNetoMes: dineroToNumericString(flujoNeto),
    patrimonioNeto: dineroToNumericString(input.patrimonioNeto),
    activosTotal: dineroToNumericString(input.activosTotal),
    pasivosTotal: dineroToNumericString(input.pasivosTotal),
    ingresosMes: dineroToNumericString(input.ingresosMes),
    gastosMes: dineroToNumericString(input.gastosMes),
  };
}

export interface KpiSnapshotItem {
  kpiCodigo: string;
  /** String listo para NUMERIC — los valores monetarios nunca pasan por Number() intermedio. */
  valor: string;
  semaforo: Semaforo | null;
}

export interface KpisCierreInput {
  flujoNetoMes: Dinero<number>;
  patrimonioNeto: Dinero<number>;
  /**
   * Insumos de los ratios, como string `NUMERIC` exacto — mismo criterio que
   * `lib/kpi.ts`. Antes eran `number`: el comentario decía "no dinero
   * persistido", pero `ingresosMes` y `gastoMensualBase` SON dinero, y lo que
   * no se persistía era el ratio, no el insumo. La conversión ocurre una sola
   * vez dentro de `kpi.ts`.
   */
  ingresosMes: MontoExacto;
  gastosMes: MontoExacto;
  cuotasMensuales: MontoExacto;
  fondoEmergenciaDisponible: MontoExacto;
  gastoMensualBase: MontoExacto;
  /**
   * Insumos de los KPIs que §5.11 declara y que no entraban en el cierre.
   *
   * Todos opcionales, y ninguno se inventa: un KPI cuyo insumo no llegó NO se
   * guarda. Un `0.00` en `kpi_valores_snapshot` no es "no había dato", es "el
   * valor era cero", y el gráfico histórico no sabe distinguirlos — dibujaría
   * una caída a cero donde solo hubo una consulta que no se hizo.
   */
  activosTotal?: MontoExacto;
  pasivosTotal?: MontoExacto;
  saldosTarjetas?: MontoExacto;
  limitesTarjetas?: MontoExacto;
  presupuestadoMes?: MontoExacto;
  gastadoPresupuestoMes?: MontoExacto;
  hormigaMes?: MontoExacto;
  saldoTotalCuentas?: MontoExacto;
  promedioGastosMensual?: MontoExacto;
  scoreInputs: KpiInputs;
}

/**
 * Función pura: los KPIs que se guardan en cada cierre (§5.11, §5.19).
 * Reutiliza las mismas funciones de `lib/kpi.ts` que ya usa el dashboard en
 * vivo — no hay una segunda lógica de cálculo paralela.
 */
export function calcularKpisCierre(input: KpisCierreInput): KpiSnapshotItem[] {
  const { tasaPct, semaforo: semaforoTasa } = calcularTasaAhorro(input.ingresosMes, input.gastosMes);
  const { mesesCobertura, semaforo: semaforoFondo } = calcularCoberturaFondoEmergencia(
    input.fondoEmergenciaDisponible,
    input.gastoMensualBase,
  );
  const { dtiPct, semaforo: semaforoDti } = calcularDTI(input.cuotasMensuales, input.ingresosMes);
  const salud = calcularScoreSalud(input.scoreInputs);
  const semaforoSalud: Semaforo =
    salud.etiqueta === "Crítico" ? "rojo" : salud.etiqueta === "Regular" ? "amarillo" : "verde";

  const flujoNetoStr = dineroToNumericString(input.flujoNetoMes);
  const semaforoBalance: Semaforo = Number(flujoNetoStr) > 0 ? "verde" : "rojo";

  const items: KpiSnapshotItem[] = [
    { kpiCodigo: "balance_mes", valor: flujoNetoStr, semaforo: semaforoBalance },
    { kpiCodigo: "patrimonio_neto", valor: dineroToNumericString(input.patrimonioNeto), semaforo: null },
    { kpiCodigo: "tasa_ahorro", valor: tasaPct.toString(), semaforo: semaforoTasa },
    { kpiCodigo: "cobertura_fondo_emergencia", valor: mesesCobertura.toString(), semaforo: semaforoFondo },
    { kpiCodigo: "dti", valor: dtiPct.toString(), semaforo: semaforoDti },
    { kpiCodigo: "score_salud", valor: salud.score.toString(), semaforo: semaforoSalud },
  ];

  // ── El resto del catálogo de §5.11 ──────────────────────────────────────
  //
  // Cada uno se guarda SOLO si su insumo llegó. La alternativa —emitirlos
  // siempre con `0.00` cuando falta el dato— es la que hay que evitar: el
  // gráfico de evolución no puede distinguir "cero" de "no se midió", así que
  // un mes sin datos dibujaría una caída a cero que nunca ocurrió.

  // #4★ Utilización de crédito.
  if (input.saldosTarjetas !== undefined && input.limitesTarjetas !== undefined) {
    const { pct, semaforo } = calcularUtilizacionCredito(input.saldosTarjetas, input.limitesTarjetas);
    // Sin límite y sin saldo no hay nada que medir, y el semáforo viene `null`:
    // en ese caso no se guarda fila. Un espacio sin tarjetas no tiene una
    // utilización del 0%, no tiene utilización.
    if (semaforo !== null) {
      items.push({ kpiCodigo: "utilizacion_credito", valor: pct.toString(), semaforo });
    }
  }

  // #7★ Ejecución de presupuesto.
  if (input.presupuestadoMes !== undefined && input.gastadoPresupuestoMes !== undefined) {
    const { pct, semaforo } = calcularEjecucionPresupuesto(
      input.gastadoPresupuestoMes,
      input.presupuestadoMes,
    );
    if (semaforo !== null) {
      items.push({ kpiCodigo: "ejecucion_presupuesto", valor: pct.toString(), semaforo });
    }
  }

  // #8 Liquidez: lo que hay en cuentas contra el gasto mensual promedio.
  if (input.saldoTotalCuentas !== undefined && input.promedioGastosMensual !== undefined) {
    const { mesesLiquidez, semaforo } = calcularLiquidez(
      input.saldoTotalCuentas,
      input.promedioGastosMensual,
    );
    items.push({ kpiCodigo: "liquidez", valor: mesesLiquidez.toString(), semaforo });
  }

  // #9 Endeudamiento patrimonial.
  if (input.activosTotal !== undefined && input.pasivosTotal !== undefined) {
    const { pct, semaforo } = calcularEndeudamientoPatrimonial(input.pasivosTotal, input.activosTotal);
    items.push({ kpiCodigo: "endeudamiento_patrimonial", valor: pct.toString(), semaforo });
  }

  // #10 Gasto hormiga: informativo, sin umbral en el documento. Se guarda con
  // `semaforo: null` en vez de inventarle uno — §5.11 lo marca "informativo +
  // tendencia", y la tendencia sale de tener la serie, que es justo lo que este
  // snapshot construye.
  if (input.hormigaMes !== undefined) {
    items.push({ kpiCodigo: "gasto_hormiga_mensual", valor: input.hormigaMes, semaforo: null });
  }

  return items;
}

/**
 * Combina cierres históricos pasados con el punto en tiempo real actual para gráficos.
 */
export function construirSerieHistorica<T extends { anio: number; mes: number }>(
  cierresPasados: T[],
  puntoActual: T,
): T[] {
  return [...cierresPasados, puntoActual];
}
