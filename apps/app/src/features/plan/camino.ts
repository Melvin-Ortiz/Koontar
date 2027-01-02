// El camino de una meta: lo que se fue juntando, mes por mes, y lo que viene si se aparta cierto
// monto. De aquí salen las barras, los hitos y el "¿y si apartas más?". Lógica pura.
import { aCentavos, deCentavos, fechas, type Fecha, type TextoMonto } from '@koontar/core';

export type PuntoCamino = {
  fecha: Fecha;
  monto: TextoMonto;
  /** `llevabas`: al cerrar un mes pasado. `hoy`. `viene`: si se sigue apartando lo mismo. */
  cuando: 'llevabas' | 'hoy' | 'viene';
};

type AporteFecha = { fecha: Fecha; monto: TextoMonto };

const techo = (a: bigint, b: bigint) => (a + b - 1n) / b;
const mesDe = (f: Fecha) => {
  const { anio, mes } = fechas.partes(f);
  return anio * 12 + mes;
};

/** Meses que faltan apartando `alMes`. Null si no se puede saber o pasa de 50 años. */
export function mesesQueFaltan(
  objetivo: TextoMonto,
  apartado: TextoMonto,
  alMes: TextoMonto,
): number | null {
  const falta = aCentavos(objetivo) - aCentavos(apartado);
  if (falta <= 0n) return 0;
  const m = aCentavos(alMes);
  if (m <= 0n) return null;
  const n = Number(techo(falta, m));
  return n > 600 ? null : n;
}

/**
 * Las barras: hasta cinco meses pasados, hoy y lo que viene. Si lo que viene no cabe, cada barra
 * junta varios meses; la última siempre es la meta completa.
 */
export function caminoMeta({
  aportes,
  apartado,
  objetivo,
  alMes,
  hoy,
  barras = 14,
}: {
  aportes: readonly AporteFecha[];
  apartado: TextoMonto;
  objetivo: TextoMonto;
  alMes: TextoMonto;
  hoy: Fecha;
  barras?: number;
}): PuntoCamino[] {
  const lleva = aCentavos(apartado);
  const primero = aportes.reduce<Fecha | null>((a, x) => (!a || x.fecha < a ? x.fecha : a), null);
  const pasados = primero ? Math.min(5, Math.max(0, mesDe(hoy) - mesDe(primero))) : 0;
  const puntos: PuntoCamino[] = [];
  for (let k = pasados; k >= 1; k--) {
    const fin = fechas.finDeMes(fechas.sumarMeses(fechas.inicioDeMes(hoy), -k));
    const despues = aportes.reduce((s, x) => (x.fecha > fin ? s + aCentavos(x.monto) : s), 0n);
    puntos.push({ fecha: fin, monto: deCentavos(lleva - despues), cuando: 'llevabas' });
  }
  puntos.push({ fecha: hoy, monto: deCentavos(lleva), cuando: 'hoy' });
  const faltan = mesesQueFaltan(objetivo, apartado, alMes);
  if (!faltan) return puntos;
  const caben = Math.max(3, barras - puntos.length);
  const salto = Math.ceil(faltan / caben);
  const meta = aCentavos(objetivo);
  for (let n = faltan % salto || salto; n <= faltan; n += salto) {
    const va = lleva + aCentavos(alMes) * BigInt(n);
    puntos.push({
      fecha: fechas.sumarMeses(hoy, n),
      monto: deCentavos(va > meta ? meta : va),
      cuando: 'viene',
    });
  }
  return puntos;
}

export type Hito = {
  pct: 25 | 50 | 75 | 100;
  monto: TextoMonto;
  logrado: boolean;
  /** El día en que se llegó, o el mes en que se llegaría. Null si a este paso no se sabe. */
  fecha: Fecha | null;
};

/** La meta partida en cuatro: cuándo se logró cada parte y cuándo tocaría la que sigue. */
export function hitosMeta({
  aportes,
  apartado,
  objetivo,
  alMes,
  hoy,
}: {
  aportes: readonly AporteFecha[];
  apartado: TextoMonto;
  objetivo: TextoMonto;
  alMes: TextoMonto;
  hoy: Fecha;
}): Hito[] {
  const lleva = aCentavos(apartado);
  const orden = [...aportes].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  // Con más aportes de los que se leen, lo de antes cuenta como punto de partida.
  const base = lleva - orden.reduce((s, x) => s + aCentavos(x.monto), 0n);
  return ([25, 50, 75, 100] as const).map((pct) => {
    const monto = techo(aCentavos(objetivo) * BigInt(pct), 100n);
    if (lleva >= monto) {
      // Se cuenta la última vez que se cruzó: si se retiró y se volvió a juntar, es la de ahora.
      let va = base;
      let fecha: Fecha | null = null;
      for (const x of orden) {
        const antes = va;
        va += aCentavos(x.monto);
        if (antes < monto && va >= monto) fecha = x.fecha;
      }
      return { pct, monto: deCentavos(monto), logrado: true, fecha };
    }
    const n = mesesQueFaltan(deCentavos(monto), apartado, alMes);
    return {
      pct,
      monto: deCentavos(monto),
      logrado: false,
      fecha: n === null ? null : fechas.sumarMeses(hoy, n),
    };
  });
}

export type Cada = 'semanal' | 'quincenal' | 'mensual';

/** Lo que suma en un mes apartar eso cada cierto tiempo. */
export function alMesDe(monto: TextoMonto, cada: Cada): TextoMonto {
  const c = aCentavos(monto);
  return deCentavos(cada === 'mensual' ? c : cada === 'quincenal' ? c * 2n : (c * 52n) / 12n);
}

/** La primera vez que se ofrece: la próxima quincena, que es cuando suele entrar dinero. */
export const primeraVez = (hoy: Fecha): Fecha => fechas.alinearQuincena(fechas.sumarDias(hoy, 1));

const REDONDOS = [1, 2.5, 5, 10];

/** Un paso redondo para subir y bajar un monto: 17,000 va de 500 en 500. */
export function pasoRedondo(monto: TextoMonto): number {
  const quiere = Math.max(1, Number(aCentavos(monto)) / 100 / 40);
  const p = 10 ** Math.floor(Math.log10(quiere));
  const k = REDONDOS.find((r) => r * p >= quiere) ?? 10;
  return Math.max(1, Math.round(k * p));
}

/** Sin fecha no hay un monto que pedir: lo que haría falta para llegar en un año, redondo. */
export function sugerencia(falta: TextoMonto): TextoMonto {
  const f = aCentavos(falta);
  if (f <= 0n) return '0.00';
  const paso = BigInt(pasoRedondo(deCentavos(f / 12n + 1n))) * 100n;
  return deCentavos(techo(f, 12n * paso) * paso);
}

/**
 * Los montos entre los que se puede mover el "¿y si apartas…?": de un cuarto de lo de ahora al
 * triple, sin pasar de lo que falta. Siempre incluye el de partida.
 */
export function rangoAporte(
  falta: TextoMonto,
  partida: TextoMonto,
): { min: number; max: number; paso: number } {
  const p = Number(aCentavos(partida)) / 100;
  const f = Number(aCentavos(falta)) / 100;
  const paso = pasoRedondo(partida);
  const arriba = Math.min(Math.ceil((p * 3) / paso) * paso, Math.ceil(f / paso) * paso);
  return {
    min: Math.max(paso, Math.floor((p * 0.25) / paso) * paso),
    max: Math.max(arriba, Math.ceil(p / paso) * paso),
    paso,
  };
}
