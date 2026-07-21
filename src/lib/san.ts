import type { Dinero } from "dinero.js";
import { numericStringToDinero, sumarMontos, restarMontos, ceroMonto } from "./money";

export type FrecuenciaSAN = "semanal" | "quincenal" | "mensual";

/**
 * Calula la fecha en que le toca el pozo al usuario (1-indexed).
 */
export function calcularFechaTurno(
  fechaInicio: Date,
  turnoNumero: number,
  frecuencia: FrecuenciaSAN
): Date {
  const f = new Date(fechaInicio);
  const offsetTurno = Math.max(0, turnoNumero - 1);

  if (frecuencia === "semanal") {
    f.setDate(f.getDate() + offsetTurno * 7);
  } else if (frecuencia === "quincenal") {
    f.setDate(f.getDate() + offsetTurno * 15);
  } else if (frecuencia === "mensual") {
    f.setMonth(f.getMonth() + offsetTurno);
  }
  return f;
}

/**
 * Calcula la fecha estimada de finalización del SAN.
 */
export function calcularFechaFin(
  fechaInicio: Date,
  numParticipantes: number,
  frecuencia: FrecuenciaSAN
): Date {
  return calcularFechaTurno(fechaInicio, numParticipantes, frecuencia);
}

/**
 * Calcula el monto del pozo acumulado.
 */
export function calcularMontoPozo(
  cuotaMonto: Dinero<number>,
  numParticipantes: number
): Dinero<number> {
  let resultado = cuotaMonto;
  for (let i = 1; i < numParticipantes; i++) {
    resultado = sumarMontos([resultado, cuotaMonto]);
  }
  return resultado;
}

/**
 * Retorna el saldo neto del SAN desde la perspectiva del usuario.
 * Positivo = recibió pozo pero debe cuotas futuras (compromiso).
 * Negativo = ha pagado cuotas pero no ha cobrado el pozo (activo por cobrar).
 * Cero = equilibrio o SAN completado.
 */
export function calcularSaldoNeto(
  cuotasPagadas: number,
  cuotaMonto: Dinero<number>,
  pozoCobrado: boolean,
  montoPozo: Dinero<number>,
  codigoMoneda: string = "DOP"
): Dinero<number> {
  let totalAportado = ceroMonto(codigoMoneda);
  for (let i = 0; i < cuotasPagadas; i++) {
    totalAportado = sumarMontos([totalAportado, cuotaMonto]);
  }
  const totalRecibido = pozoCobrado ? montoPozo : ceroMonto(codigoMoneda);
  return restarMontos(totalRecibido, totalAportado);
}
