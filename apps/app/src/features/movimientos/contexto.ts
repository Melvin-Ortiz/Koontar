// Un movimiento entre los suyos: cuántas veces se repite ese nombre, cuánto suele ser y cuánto va.
import {
  aCentavos,
  deCentavos,
  fechas,
  proporcion,
  type Fecha,
  type TextoMonto,
} from '@koontar/core';

import type { Hecho } from '../historia/datos';

export type Contexto = {
  veces: number;
  /** Lo que suman, en la moneda principal. */
  total: TextoMonto;
  promedio: TextoMonto;
  /** Cuánto se sale este de lo normal: 1.3 es un 30 % más. null si no hay con qué comparar. */
  frente: number | null;
  /** Lo de cada mes, del más viejo al más nuevo. */
  meses: { mes: Fecha; total: TextoMonto }[];
  /** Los otros, del más nuevo al más viejo. */
  otros: Hecho[];
};

const abs = (m: TextoMonto) => {
  const c = aCentavos(m);
  return c < 0n ? -c : c;
};
const clave = (s: string) => s.trim().toLocaleLowerCase('es');

export function contextoDe(
  historia: readonly Hecho[],
  id: string,
  hoy: Fecha,
  cuantosMeses = 6,
): Contexto | null {
  const este = historia.find((h) => h.id === id);
  if (!este || !este.nombre.trim() || (este.tipo !== 'gasto' && este.tipo !== 'ingreso'))
    return null;
  const mes = fechas.inicioDeMes(hoy);
  const desde = fechas.sumarMeses(mes, -(cuantosMeses - 1));
  const suyos = historia
    .filter(
      (h) =>
        h.tipo === este.tipo &&
        !h.devolucion &&
        clave(h.nombre) === clave(este.nombre) &&
        (h.id === id || (h.fecha >= desde && h.fecha <= hoy)),
    )
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  const total = suyos.reduce((s, h) => s + abs(h.base), 0n);
  const otros = suyos.filter((h) => h.id !== id);
  const normal =
    otros.length >= 2 ? otros.reduce((s, h) => s + abs(h.base), 0n) / BigInt(otros.length) : null;
  return {
    veces: suyos.length,
    total: deCentavos(total),
    promedio: deCentavos(total / BigInt(suyos.length)),
    frente: normal ? proporcion(deCentavos(abs(este.base)), deCentavos(normal)) : null,
    meses: Array.from({ length: cuantosMeses }, (_, i) => {
      const m = fechas.sumarMeses(desde, i);
      return {
        mes: m,
        total: deCentavos(
          suyos
            .filter((h) => h.fecha.slice(0, 7) === m.slice(0, 7))
            .reduce((s, h) => s + abs(h.base), 0n),
        ),
      };
    }),
    otros,
  };
}
