// Cuánto vale la hora y cuánto pagan las que se trabajan de más, según el Código de Trabajo
// (artículos 203 a 205) y su reglamento 258-93: el sueldo del mes entre 23.83 días y 8 horas.
import { aCentavos, deCentavos, type TextoMonto } from '@koontar/core';

/** 23.83 días por 8 horas, en centésimas. */
const HORAS_MES = 19064n;

/** Lo que se paga por cada hora, en porciento de la hora corriente. */
export const PAGO_HORA = {
  /** Después de las 44 de la semana y hasta 68: un 35 % más. */
  extra: 135,
  /** En el día libre, en feriado o pasadas las 68 de la semana: el doble. */
  doble: 200,
  /** De 9 de la noche a 7 de la mañana: solo el 15 % que se suma a lo de siempre. */
  noche: 15,
} as const;

export type Horas = Record<keyof typeof PAGO_HORA, number>;

export function valorHora(bruto: TextoMonto): TextoMonto {
  return deCentavos((aCentavos(bruto) * 100n + HORAS_MES / 2n) / HORAS_MES);
}

/** Lo que suman las horas del mes, antes de descuentos. */
export function pagoHoras(bruto: TextoMonto, h: Horas): TextoMonto {
  const pesos = (Object.keys(PAGO_HORA) as (keyof Horas)[]).reduce(
    (n, k) => n + BigInt(Math.round(h[k])) * BigInt(PAGO_HORA[k]),
    0n,
  );
  return deCentavos((aCentavos(bruto) * pesos + HORAS_MES / 2n) / HORAS_MES);
}
