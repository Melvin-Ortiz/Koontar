/**
 * Simulador comparador de estrategias de pago de deudas (doc 5.4.4).
 * "Dado el conjunto de deudas activas y un extra mensual, calcular por
 * estrategia (bola de nieve, avalancha, manual) la fecha en que cada deuda
 * se liquida, la fecha final libre de deudas, e intereses totales pagados."
 *
 * Reutiliza `ordenarDeudasEstrategia` (amortizacion.ts, ya con test) para el
 * criterio de orden -- este módulo solo agrega la simulación mes a mes que
 * esa función explícitamente dejaba fuera de alcance.
 *
 * Todo el cómputo corre en unidades menores enteras (centavos) vía dinero.js,
 * igual que amortizacion.ts -- nunca aritmética de punto flotante sobre un
 * monto. `tasaMensual` es un ratio adimensional (no dinero), mismo criterio
 * que lib/kpi.ts y lib/amortizacion.ts.
 *
 * Simplificación documentada: si el pago de una deuda (mínimo + excedente
 * "bola de nieve") supera su saldo dentro de un mismo mes, el sobrante NO se
 * reasigna a la siguiente deuda ese mismo mes -- se aplica recién el mes
 * siguiente, cuando el mínimo de la deuda ya liquidada se libera. Esto puede
 * retrasar el resultado en, como máximo, 1 mes frente al óptimo matemático
 * exacto; nunca lo adelanta (nunca sobreestima qué tan rápido el usuario
 * queda libre de deudas).
 */

import { numericStringToDinero, dineroToNumericString } from "./money";
import { dinero, toSnapshot, type Dinero } from "dinero.js";
import { monedaDinero } from "./money";
import { ordenarDeudasEstrategia, type DeudaEstrategia } from "./amortizacion";
import type { CodigoMoneda } from "./format";

/** Tope de seguridad (50 años): si no converge en esto, los mínimos dados no cubren el interés generado. */
const TOPE_MESES_SEGURIDAD = 600;

export interface DeudaSimulacion {
  id: string;
  nombre: string;
  /** NUMERIC string. */
  saldo: string;
  /** Ratio mensual, ej. 0.02 para 2% mensual -- no es TNA/TEA anual. */
  tasaMensual: number;
  /** NUMERIC string -- lo que el usuario paga cada mes si no se acelera esta deuda. */
  pagoMinimo: string;
}

export interface ResultadoDeudaSimulada {
  id: string;
  nombre: string;
  mesesHastaLiquidar: number;
  interesTotalPagado: string;
}

export type NombreEstrategia = "bola_de_nieve" | "avalancha" | "manual";

export interface ResultadoEstrategia {
  estrategia: NombreEstrategia;
  deudas: ResultadoDeudaSimulada[];
  mesesHastaLibertad: number;
  interesTotalGeneral: string;
  /** false si excede TOPE_MESES_SEGURIDAD -- los mínimos no cubren el interés generado. */
  convergio: boolean;
}

function montoAUnidades(d: Dinero<number>): number {
  return toSnapshot(d).amount;
}

function unidadesAString(unidades: number, moneda: CodigoMoneda): string {
  return dineroToNumericString(dinero({ amount: Math.round(unidades), currency: monedaDinero(moneda) }));
}

/**
 * Simula mes a mes el pago de un conjunto de deudas en el `ordenIds` dado
 * (ya resuelto por estrategia o por arrastre manual del usuario). Cada mes:
 * se acumula interés sobre el saldo, se paga el mínimo a todas, y la primera
 * deuda del orden que aún tenga saldo recibe además el "excedente bola de
 * nieve" (extra mensual + mínimos de deudas ya liquidadas).
 */
export function simularEstrategia(
  deudas: DeudaSimulacion[],
  extraMensual: string,
  ordenIds: string[],
  moneda: CodigoMoneda,
  estrategia: NombreEstrategia,
): ResultadoEstrategia {
  if (deudas.length === 0) {
    return { estrategia, deudas: [], mesesHastaLibertad: 0, interesTotalGeneral: "0.00", convergio: true };
  }

  const extraUnidades = montoAUnidades(numericStringToDinero(extraMensual || "0.00", moneda));

  const estados = ordenIds.map((id) => {
    const d = deudas.find((x) => x.id === id);
    if (!d) throw new Error(`simularEstrategia: deuda "${id}" no está en el conjunto a simular`);
    return {
      id: d.id,
      nombre: d.nombre,
      saldoUnidades: montoAUnidades(numericStringToDinero(d.saldo, moneda)),
      tasaMensual: d.tasaMensual,
      minimoUnidades: montoAUnidades(numericStringToDinero(d.pagoMinimo || "0.00", moneda)),
      interesAcumuladoUnidades: 0,
      mesLiquidacion: null as number | null,
    };
  });

  let libreUnidades = extraUnidades;
  let mes = 0;
  let convergio = true;

  while (estados.some((e) => e.saldoUnidades > 0)) {
    mes += 1;
    if (mes > TOPE_MESES_SEGURIDAD) {
      convergio = false;
      break;
    }

    let objetivoAsignado = false;
    for (const e of estados) {
      if (e.saldoUnidades <= 0) continue;

      const interes = Math.round(e.saldoUnidades * e.tasaMensual);
      e.interesAcumuladoUnidades += interes;
      e.saldoUnidades += interes;

      let pago = e.minimoUnidades;
      if (!objetivoAsignado) {
        pago += libreUnidades;
        objetivoAsignado = true;
      }
      pago = Math.min(pago, e.saldoUnidades);
      e.saldoUnidades -= pago;

      if (e.saldoUnidades <= 0) {
        e.saldoUnidades = 0;
        e.mesLiquidacion = mes;
      }
    }

    libreUnidades =
      extraUnidades + estados.filter((e) => e.saldoUnidades === 0).reduce((acc, e) => acc + e.minimoUnidades, 0);
  }

  const mesesHastaLibertad = convergio
    ? Math.max(0, ...estados.map((e) => e.mesLiquidacion ?? 0))
    : TOPE_MESES_SEGURIDAD;
  const interesTotalGeneralUnidades = estados.reduce((acc, e) => acc + e.interesAcumuladoUnidades, 0);

  return {
    estrategia,
    deudas: estados.map((e) => ({
      id: e.id,
      nombre: e.nombre,
      mesesHastaLiquidar: e.mesLiquidacion ?? TOPE_MESES_SEGURIDAD,
      interesTotalPagado: unidadesAString(e.interesAcumuladoUnidades, moneda),
    })),
    mesesHastaLibertad,
    interesTotalGeneral: unidadesAString(interesTotalGeneralUnidades, moneda),
    convergio,
  };
}

function ordenPorEstrategia(deudas: DeudaSimulacion[], estrategia: "bola_de_nieve" | "avalancha"): string[] {
  const paraOrdenar: DeudaEstrategia[] = deudas.map((d) => ({
    id: d.id,
    nombre: d.nombre,
    saldo: Number(d.saldo),
    tasaMensual: d.tasaMensual,
    pagoMinimo: Number(d.pagoMinimo),
  }));
  return ordenarDeudasEstrategia(paraOrdenar, estrategia).map((d) => d.id);
}

export interface ComparacionEstrategias {
  bolaDeNieve: ResultadoEstrategia;
  avalancha: ResultadoEstrategia;
  manual: ResultadoEstrategia | null;
}

/**
 * Comparador lado a lado (doc 5.4.4): bola de nieve y avalancha se calculan
 * siempre con su propio criterio de orden; "manual" solo se calcula si el
 * usuario dio un orden completo (mismo tamaño que `deudas`).
 */
export function compararEstrategias(
  deudas: DeudaSimulacion[],
  extraMensual: string,
  moneda: CodigoMoneda,
  ordenManualIds?: string[],
): ComparacionEstrategias {
  const bolaDeNieve = simularEstrategia(
    deudas,
    extraMensual,
    ordenPorEstrategia(deudas, "bola_de_nieve"),
    moneda,
    "bola_de_nieve",
  );
  const avalancha = simularEstrategia(
    deudas,
    extraMensual,
    ordenPorEstrategia(deudas, "avalancha"),
    moneda,
    "avalancha",
  );
  const manual =
    ordenManualIds && ordenManualIds.length === deudas.length
      ? simularEstrategia(deudas, extraMensual, ordenManualIds, moneda, "manual")
      : null;

  return { bolaDeNieve, avalancha, manual };
}
