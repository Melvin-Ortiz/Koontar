/**
 * Motor de Amortización de Deudas y Estrategias de Pago.
 * Basado en las especificaciones del documento maestro (§5.4.2, §5.4.3, §5.4.4).
 *
 * Reescrito: la versión anterior calculaba cuota/interés/capital/saldo como
 * `number` con `Math.round(x * 100) / 100` -- exactamente el anti-patrón que
 * `money.ts` prohíbe (mismo error, ya corregido una vez antes, en el motor de
 * presupuesto float muerto eliminado en c54f316). No estaba conectado a
 * ningún componente real (grep confirma cero importaciones fuera de su
 * propio test), así que no hay caller que migrar -- se corrige en el lugar.
 *
 * Los montos de cada cuota viajan como string NUMERIC (mismo contrato que el
 * resto del proyecto) y se calculan en unidades menores enteras (centavos)
 * vía dinero.js, nunca con aritmética de punto flotante sobre el monto. Las
 * TASAS (TNA/TEA/tasa periódica) SÍ son `number` -- son ratios adimensionales,
 * no dinero, mismo criterio que lib/kpi.ts (calcularDTI, calcularTasaAhorro).
 *
 * Cuadre exacto: el último periodo absorbe el residuo de redondeo (su
 * capital = saldo pendiente exacto) -- la suma de capital de todas las
 * cuotas siempre es exactamente el principal original, sin diferencia de
 * centavos (verificado en amortizacion.test.ts).
 */

import { dinero, toSnapshot, type Dinero } from "dinero.js";
import { numericStringToDinero, dineroToNumericString, monedaDinero } from "./money";
import type { CodigoMoneda } from "./format";

export type SistemaAmortizacion = "frances" | "aleman" | "americano";
export type TasaTipo = "nominal" | "efectiva";
export type TasaCapitalizacion = "mensual" | "trimestral" | "semestral" | "anual";

export interface FilaAmortizacion {
  numeroCuota: number;
  cuota: string;
  interes: string;
  capital: string;
  saldo: string;
}

export interface TablaAmortizacion {
  tasaMensual: number;
  tea: number;
  filas: FilaAmortizacion[];
}

const PERIODOS_POR_ANIO: Record<TasaCapitalizacion, number> = {
  mensual: 12,
  trimestral: 4,
  semestral: 2,
  anual: 1,
};

/**
 * Tasa Efectiva Anual (§5.4.2). Con tipo "efectiva" la tasa dada YA es la
 * TEA. Con tipo "nominal" se capitaliza según el periodo declarado:
 * TEA = (1 + TNA/m)^m − 1. Ejemplo spec: TNA 24% capitalización mensual
 * (m=12) -> TEA 26.82%.
 */
export function calcularTEA(
  tasaAnualPct: number,
  tasaTipo: TasaTipo = "nominal",
  capitalizacion: TasaCapitalizacion = "mensual",
): number {
  const tasaAnual = tasaAnualPct / 100;
  if (tasaTipo === "efectiva") return tasaAnual;
  const m = PERIODOS_POR_ANIO[capitalizacion];
  return Math.pow(1 + tasaAnual / m, m) - 1;
}

/** Tasa mensual efectiva equivalente a la TEA: (1+TEA)^(1/12) − 1. */
export function calcularTasaMensual(
  tasaAnualPct: number,
  tasaTipo: TasaTipo = "nominal",
  capitalizacion: TasaCapitalizacion = "mensual",
): number {
  const tea = calcularTEA(tasaAnualPct, tasaTipo, capitalizacion);
  return Math.pow(1 + tea, 1 / 12) - 1;
}

function montoAUnidadesMenores(d: Dinero<number>): number {
  return toSnapshot(d).amount;
}

function unidadesAString(unidades: number, moneda: CodigoMoneda): string {
  const d = dinero({ amount: Math.round(unidades), currency: monedaDinero(moneda) });
  return dineroToNumericString(d);
}

/**
 * Cuota fija mensual del método francés (§5.4.3):
 * Cuota = P × [ i × (1+i)^n ] ÷ [ (1+i)^n − 1 ]. Con i = 0, Cuota = P/n.
 * Recibe la tasa MENSUAL ya resuelta (ver calcularTasaMensual) y el
 * principal como unidades menores enteras (centavos).
 */
function calcularCuotaFrancesaUnidades(principalUnidades: number, tasaMensual: number, numCuotas: number): number {
  if (tasaMensual === 0) return principalUnidades / numCuotas;
  const factor = Math.pow(1 + tasaMensual, numCuotas);
  return (principalUnidades * (tasaMensual * factor)) / (factor - 1);
}

/**
 * Sistema francés (cuota fija) -- §5.4.3. La tabla se autogenera completa
 * (columnas #, cuota, interés, capital, saldo) al registrar el préstamo.
 */
export function generarTablaFrances(
  principal: string,
  tasaAnualPct: number,
  tasaTipo: TasaTipo,
  capitalizacion: TasaCapitalizacion,
  plazoMeses: number,
  moneda: CodigoMoneda,
): TablaAmortizacion {
  if (plazoMeses < 1) throw new Error("El plazo debe ser de al menos 1 cuota");

  const tasaMensual = calcularTasaMensual(tasaAnualPct, tasaTipo, capitalizacion);
  const tea = calcularTEA(tasaAnualPct, tasaTipo, capitalizacion);
  const principalUnidades = montoAUnidadesMenores(numericStringToDinero(principal, moneda));
  const cuotaUnidades = calcularCuotaFrancesaUnidades(principalUnidades, tasaMensual, plazoMeses);

  const filas: FilaAmortizacion[] = [];
  let saldoUnidades = principalUnidades;

  for (let k = 1; k <= plazoMeses; k++) {
    const esUltima = k === plazoMeses;
    const interesUnidades = Math.round(saldoUnidades * tasaMensual);
    const capitalUnidades = esUltima ? saldoUnidades : Math.round(cuotaUnidades) - interesUnidades;
    const cuotaFilaUnidades = esUltima ? capitalUnidades + interesUnidades : Math.round(cuotaUnidades);

    saldoUnidades -= capitalUnidades;

    filas.push({
      numeroCuota: k,
      cuota: unidadesAString(cuotaFilaUnidades, moneda),
      interes: unidadesAString(interesUnidades, moneda),
      capital: unidadesAString(capitalUnidades, moneda),
      saldo: unidadesAString(saldoUnidades, moneda),
    });
  }

  return { tasaMensual, tea, filas };
}

/**
 * Sistema alemán (capital constante) -- §5.4.3. Capital_k = P ÷ n fijo; la
 * cuota arranca alta (interés sobre saldo completo) y decrece cada periodo.
 */
export function generarTablaAleman(
  principal: string,
  tasaAnualPct: number,
  tasaTipo: TasaTipo,
  capitalizacion: TasaCapitalizacion,
  plazoMeses: number,
  moneda: CodigoMoneda,
): TablaAmortizacion {
  if (plazoMeses < 1) throw new Error("El plazo debe ser de al menos 1 cuota");

  const tasaMensual = calcularTasaMensual(tasaAnualPct, tasaTipo, capitalizacion);
  const tea = calcularTEA(tasaAnualPct, tasaTipo, capitalizacion);
  const principalUnidades = montoAUnidadesMenores(numericStringToDinero(principal, moneda));
  const capitalFijoUnidades = Math.round(principalUnidades / plazoMeses);

  const filas: FilaAmortizacion[] = [];
  let saldoUnidades = principalUnidades;

  for (let k = 1; k <= plazoMeses; k++) {
    const esUltima = k === plazoMeses;
    const interesUnidades = Math.round(saldoUnidades * tasaMensual);
    const capitalUnidades = esUltima ? saldoUnidades : capitalFijoUnidades;
    const cuotaUnidades = capitalUnidades + interesUnidades;

    saldoUnidades -= capitalUnidades;

    filas.push({
      numeroCuota: k,
      cuota: unidadesAString(cuotaUnidades, moneda),
      interes: unidadesAString(interesUnidades, moneda),
      capital: unidadesAString(capitalUnidades, moneda),
      saldo: unidadesAString(saldoUnidades, moneda),
    });
  }

  return { tasaMensual, tea, filas };
}

/**
 * Sistema americano (bullet) -- §5.4.3. Solo intereses periódicos; el
 * capital completo se liquida en la última cuota.
 */
export function generarTablaAmericano(
  principal: string,
  tasaAnualPct: number,
  tasaTipo: TasaTipo,
  capitalizacion: TasaCapitalizacion,
  plazoMeses: number,
  moneda: CodigoMoneda,
): TablaAmortizacion {
  if (plazoMeses < 1) throw new Error("El plazo debe ser de al menos 1 cuota");

  const tasaMensual = calcularTasaMensual(tasaAnualPct, tasaTipo, capitalizacion);
  const tea = calcularTEA(tasaAnualPct, tasaTipo, capitalizacion);
  const principalUnidades = montoAUnidadesMenores(numericStringToDinero(principal, moneda));
  const interesUnidades = Math.round(principalUnidades * tasaMensual);

  const filas: FilaAmortizacion[] = [];
  for (let k = 1; k <= plazoMeses; k++) {
    const esUltima = k === plazoMeses;
    const capitalUnidades = esUltima ? principalUnidades : 0;
    const cuotaUnidades = capitalUnidades + interesUnidades;
    const saldoUnidades = esUltima ? 0 : principalUnidades;

    filas.push({
      numeroCuota: k,
      cuota: unidadesAString(cuotaUnidades, moneda),
      interes: unidadesAString(interesUnidades, moneda),
      capital: unidadesAString(capitalUnidades, moneda),
      saldo: unidadesAString(saldoUnidades, moneda),
    });
  }

  return { tasaMensual, tea, filas };
}

/** Despacha al generador según el sistema de amortización elegido. */
export function generarTablaAmortizacion(
  sistema: SistemaAmortizacion,
  principal: string,
  tasaAnualPct: number,
  tasaTipo: TasaTipo,
  capitalizacion: TasaCapitalizacion,
  plazoMeses: number,
  moneda: CodigoMoneda,
): TablaAmortizacion {
  switch (sistema) {
    case "frances":
      return generarTablaFrances(principal, tasaAnualPct, tasaTipo, capitalizacion, plazoMeses, moneda);
    case "aleman":
      return generarTablaAleman(principal, tasaAnualPct, tasaTipo, capitalizacion, plazoMeses, moneda);
    case "americano":
      return generarTablaAmericano(principal, tasaAnualPct, tasaTipo, capitalizacion, plazoMeses, moneda);
  }
}

export interface DeudaEstrategia {
  id: string;
  nombre: string;
  saldo: number;
  tasaMensual: number; // e.g. 0.02 para 24% anual
  pagoMinimo: number;
}

/**
 * Ordena deudas para estrategia de pago (§5.4.4):
 * - "bola_de_nieve": menor saldo primero (impulso psicológico)
 * - "avalancha": mayor tasa primero (óptimo matemático de intereses)
 *
 * Fuera de alcance de esta sesión el simulador comparador completo
 * (fechas de liquidación, intereses totales por estrategia) -- esto es solo
 * el criterio de orden, ya usado por session anterior y cubierto por test.
 */
export function ordenarDeudasEstrategia(
  deudas: DeudaEstrategia[],
  estrategia: "bola_de_nieve" | "avalancha"
): DeudaEstrategia[] {
  const copia = [...deudas];
  if (estrategia === "bola_de_nieve") {
    return copia.sort((a, b) => a.saldo - b.saldo);
  } else {
    return copia.sort((a, b) => b.tasaMensual - a.tasaMensual);
  }
}
