import type { Dinero } from "dinero.js";
import { numericStringToDinero, sumarMontos, restarMontos, ceroMonto, dineroToNumericString } from "./money";

export interface SnapshotCierreInput {
  patrimonioNeto: Dinero<number>;
  activosTotal: Dinero<number>;
  pasivosTotal: Dinero<number>;
  ingresosMes: Dinero<number>;
  gastosMes: Dinero<number>;
  scoreSalud: number;
}

export interface CierreCalculado {
  flujoNetoMes: string;
  patrimonioNeto: string;
  activosTotal: string;
  pasivosTotal: string;
  ingresosMes: string;
  gastosMes: string;
  scoreSalud: number;
}

/**
 * Función pura que calcula los valores inmutables para el snapshot de cierre mensual (§5.19).
 */
export function calcularSnapshotCierre(input: SnapshotCierreInput): CierreCalculado {
  const flujoNeto = restarMontos(input.ingresosMes, input.gastosMes);

  return {
    flujoNetoMes: dineroToNumericString(flujoNeto),
    patrimonioNeto: dineroToNumericString(input.patrimonioNeto),
    activosTotal: dineroToNumericString(input.activosTotal),
    pasivosTotal: dineroToNumericString(input.pasivosTotal),
    ingresosMes: dineroToNumericString(input.ingresosMes),
    gastosMes: dineroToNumericString(input.gastosMes),
    scoreSalud: Math.min(100, Math.max(0, input.scoreSalud)),
  };
}

/**
 * Combina cierres históricos pasados con el punto en tiempo real actual para gráficos.
 */
export function construirSerieHistorica<T extends { anio: number; mes: number }>(
  cierresPasados: T[],
  puntoActual: T
): T[] {
  return [...cierresPasados, puntoActual];
}
