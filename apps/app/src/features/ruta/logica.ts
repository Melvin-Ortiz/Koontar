// Las cuentas de un plan con fecha: el mes típico de la persona, lo que ya tiene comprometido y
// cómo se calcula el plan de deudas que eligió. Lógica pura.
import {
  aCentavos,
  comparar,
  deCentavos,
  esCero,
  estadoMeta,
  extraParaPlazo,
  fechas,
  planDeSalida,
  type DeudaPlan,
  type Estrategia,
  type Fecha,
  type GastoDeCategoria,
  type ResultadoPlan,
  type TextoMonto,
} from '@koontar/core';

import type { Categoria, Meta, San } from '@/lib/tipos';

import type { Hecho } from '../historia/datos';

/** Lo que la persona decide: o un extra cada mes o la fecha para quedar libre. */
export type PlanDeudas = {
  estrategia: Estrategia;
  extra: TextoMonto | null;
  fecha: Fecha | null;
};

/** Meses del calendario hasta una fecha: del 30 de diciembre a noviembre del año siguiente, 11. */
export function mesesHasta(hoy: Fecha, fecha: Fecha): number {
  const a = fechas.partes(hoy);
  const b = fechas.partes(fecha);
  return (b.anio - a.anio) * 12 + (b.mes - a.mes);
}

/** El extra que pide el plan: el escrito, o el que hace falta para llegar a la fecha. */
export function extraDelPlan(
  deudas: readonly DeudaPlan[],
  plan: PlanDeudas,
  hoy: Fecha,
): TextoMonto {
  if (!plan.fecha) return plan.extra ?? '0.00';
  return extraParaPlazo(deudas, plan.estrategia, Math.max(mesesHasta(hoy, plan.fecha), 1), hoy);
}

export function calcularPlan(
  deudas: readonly DeudaPlan[],
  plan: PlanDeudas,
  hoy: Fecha,
): { extra: TextoMonto; resultado: ResultadoPlan } {
  const extra = extraDelPlan(deudas, plan, hoy);
  return { extra, resultado: planDeSalida(deudas, plan.estrategia, extra, hoy) };
}

/** Plazos que adelantan lo de hoy; de los que sirven, los cuatro más largos. */
export function plazosPosibles(mesesDeHoy: number | null): number[] {
  return [3, 6, 12, 18, 24, 36, 48, 60]
    .filter((m) => mesesDeHoy === null || m < mesesDeHoy)
    .slice(-4);
}

const positivo = (n: bigint) => (n < 0n ? -n : n);

/** Los meses terminados con movimientos, hasta tres: los mismos de los promedios del servidor. */
export function mesesCerrados(historia: readonly Hecho[], hoy: Fecha): Fecha[] {
  const actual = fechas.inicioDeMes(hoy);
  return [3, 2, 1]
    .map((n) => fechas.sumarMeses(actual, -n))
    .filter((m) =>
      historia.some(
        (h) =>
          fechas.inicioDeMes(h.fecha) === m &&
          h.tipo !== 'transferencia' &&
          h.categorias.length > 0,
      ),
    );
}

/**
 * Lo que nunca se propone bajar: la salud, los estudios y lo que se le da a la familia. No es la
 * app quien decide eso.
 */
const INTOCABLES = new Set(['first-aid', 'heart', 'graduation-cap', 'hand-heart', 'baby']);

/** Lo gastado en cada categoría del día a día en cada mes cerrado. Los pagos fijos no entran. */
export function gastosAjustables(
  historia: readonly Hecho[],
  categorias: readonly Pick<Categoria, 'id' | 'tipo' | 'grupo' | 'icono' | 'sistema'>[],
  hoy: Fecha,
): GastoDeCategoria[] {
  const meses = mesesCerrados(historia, hoy);
  const sirven = new Set(
    categorias
      .filter(
        (c) =>
          c.tipo === 'gasto' &&
          c.sistema === null &&
          c.grupo === 'flexible' &&
          !INTOCABLES.has(c.icono),
      )
      .map((c) => c.id),
  );
  const por = new Map<string, bigint[]>();
  for (const h of historia) {
    if (h.tipo !== 'gasto' && !h.devolucion) continue;
    const i = meses.indexOf(fechas.inicioDeMes(h.fecha));
    if (i < 0) continue;
    for (const c of h.categorias) {
      if (!sirven.has(c.id)) continue;
      const x = por.get(c.id) ?? meses.map(() => 0n);
      x[i] = x[i]! + aCentavos(c.base);
      por.set(c.id, x);
    }
  }
  return [...por].map(([id, x]) => ({
    id,
    meses: x.map((n) => deCentavos(n < 0n ? 0n : n)),
  }));
}

/** Los intereses que ya van dentro de lo gastado: los de los pagos de deudas, por mes. */
export function interesesAlMes(historia: readonly Hecho[], hoy: Fecha): TextoMonto {
  const meses = mesesCerrados(historia, hoy);
  let total = 0n;
  for (const h of historia) {
    if (h.tipo !== 'pago_deuda' || !meses.includes(fechas.inicioDeMes(h.fecha))) continue;
    for (const c of h.categorias) total += positivo(aCentavos(c.base));
  }
  return deCentavos(total / BigInt(Math.max(meses.length, 1)));
}

/** Lo que piden al mes las metas con fecha que no se han completado. */
export function metasAlMes(metas: readonly Meta[], hoy: Fecha, excepto?: string): TextoMonto {
  let total = 0n;
  for (const m of metas) {
    if (m.id === excepto) continue;
    const e = estadoMeta({
      objetivo: m.objetivo,
      apartado: m.apartado,
      creada: m.creado_en.slice(0, 10),
      fechaObjetivo: m.fecha_objetivo,
      hoy,
    });
    if (e.aportePorPeriodo) total += aCentavos(e.aportePorPeriodo);
  }
  return deCentavos(total);
}

/**
 * Las metas que pueden esperar mientras se sale de deudas, la más cara al mes primero. El fondo de
 * emergencia va de último, y solo si ya hay un mes de gastos guardado.
 */
export function metasPausables(
  metas: readonly Meta[],
  hoy: Fecha,
  hayColchon: boolean,
): { id: string; libera: TextoMonto }[] {
  return metas
    .filter((m) => m.tipo !== 'anual' && (m.tipo !== 'emergencia' || hayColchon))
    .map((m) => ({ id: m.id, fondo: m.tipo === 'emergencia', libera: metasAlMes([m], hoy) }))
    .filter((m) => !esCero(m.libera))
    .sort((a, b) => Number(a.fondo) - Number(b.fondo) || comparar(b.libera, a.libera))
    .map(({ id, libera }) => ({ id, libera }));
}

/** Las cuotas al mes de los SAN en los que se juega y que no han terminado. */
export function sanesAlMes(sanes: readonly San[], hoy: Fecha): TextoMonto {
  let total = 0n;
  for (const s of sanes) {
    if (s.terminado_en || s.mi_turno === null) continue;
    const rondas = s.participantes + (s.ronda_extra ? 1 : 0);
    if (fechas.sumarPeriodo(s.fecha_inicio, s.frecuencia, rondas - 1) < hoy) continue;
    const cuota = aCentavos(s.cuota);
    total +=
      s.frecuencia === 'semanal'
        ? (cuota * 52n) / 12n
        : s.frecuencia === 'quincenal'
          ? cuota * 2n
          : cuota;
  }
  return deCentavos(total);
}

/**
 * El mes donde se ponen los límites nuevos: este si apenas empieza, y si no el que viene. A mitad
 * de mes ya se gastó buena parte y nacerían vencidos.
 */
export function mesParaLimites(hoy: Fecha): Fecha {
  const mes = fechas.inicioDeMes(hoy);
  return fechas.partes(hoy).dia <= 7 ? mes : fechas.sumarMeses(mes, 1);
}

/** Con menos de un mes de gastos guardado, un imprevisto vuelve a la tarjeta. */
export function faltaColchon(liquido: TextoMonto, gasto: TextoMonto): boolean {
  return comparar(liquido, gasto) < 0;
}
