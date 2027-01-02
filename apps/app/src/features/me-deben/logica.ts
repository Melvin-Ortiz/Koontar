// Reparto de una cuenta entre varias personas, en centavos exactos.
import {
  aCentavos,
  deCentavos,
  fechas,
  leerEntrada,
  type Fecha,
  type TextoMonto,
} from '@koontar/core';

import { corto } from '@/lib/nombres';

export type Persona = { nombre: string; monto: string };

/** Partes iguales entre quien paga y los demás. Los centavos que sobran los pone quien paga. */
export function partesIguales(
  total: TextoMonto,
  otros: number,
): { mia: TextoMonto; cada: TextoMonto } {
  const t = aCentavos(total);
  const cada = t / BigInt(otros + 1);
  return { mia: deCentavos(t - cada * BigInt(otros)), cada: deCentavos(cada) };
}

/** Lo que queda para quien paga cuando cada quien tiene su monto; null si se pasan del total. */
export function miParte(total: TextoMonto, personas: readonly Persona[]): TextoMonto | null {
  let resto = aCentavos(total);
  for (const p of personas) resto -= aCentavos(leerEntrada(p.monto) ?? '0');
  return resto < 0n ? null : deCentavos(resto);
}

export type FaltanMeDeben = Partial<Record<'monto' | 'personas' | 'partes' | 'cuenta', string>>;

export function validarMeDeben(f: {
  total: string;
  personas: readonly Persona[];
  iguales: boolean;
  dividir: boolean;
  cuentaId: string | null;
}): FaltanMeDeben {
  const e: FaltanMeDeben = {};
  const total = leerEntrada(f.total);
  if (!total || aCentavos(total) <= 0n) e.monto = 'Escribe un monto.';
  if (f.personas.length === 0) e.personas = 'Escribe un nombre.';
  if (f.dividir && !f.cuentaId) e.cuenta = 'Elige con qué pagaste.';
  if (e.monto || e.personas || !f.dividir || !total) return e;
  if (f.iguales) {
    if (aCentavos(partesIguales(total, f.personas.length).cada) <= 0n)
      e.partes = 'El monto no alcanza para tantas partes.';
  } else if (f.personas.some((p) => aCentavos(leerEntrada(p.monto) ?? '0') <= 0n))
    e.partes = 'Escribe cuánto le toca a cada persona.';
  else if (miParte(total, f.personas) === null) e.partes = 'Las partes suman más que el total.';
  return e;
}

export type CuandoPaga = 'sin' | 'semana' | 'mes' | 'otra';

/** La fecha de cada respuesta rápida. Sin fecha o con otra, no hay ninguna que proponer. */
export function cuandoPaga(x: CuandoPaga, hoy: Fecha): Fecha | null {
  if (x === 'semana') return fechas.sumarDias(hoy, 7);
  // El último día del mes, «fin de mes» ya es el del que viene.
  if (x === 'mes')
    return fechas.finDeMes(hoy) === hoy
      ? fechas.finDeMes(fechas.sumarDias(hoy, 1))
      : fechas.finDeMes(hoy);
  return null;
}

/** "Rosa", "Rosa y Pedro" o "Rosa y 3 más": cabe en una línea con quien sea. */
export function nombrarGente(nombres: readonly string[]): string {
  if (nombres.length <= 1) return nombres[0] ?? '';
  return nombres.length === 2
    ? `${corto(nombres[0])} y ${corto(nombres[1])}`
    : `${corto(nombres[0])} y ${nombres.length - 1} más`;
}

/** Lo que se va a guardar, o qué falta para poder guardarlo. Los montos ya vienen escritos. */
export function fraseMeDeben(x: {
  dividir: boolean;
  total: string | null;
  /** Lo que devuelven entre todos. */
  otros: string | null;
  personas: readonly string[];
  cuenta: string | null;
}): { titular: string; detalle: string } {
  const detalle = x.cuenta
    ? `${x.dividir ? 'Pagaste con' : 'Sale de'} ${x.cuenta}`
    : x.dividir
      ? ''
      : 'No sale de ninguna cuenta';
  if (!x.total)
    return { titular: x.dividir ? 'Escribe el total' : 'Escribe cuánto prestaste', detalle };
  if (x.personas.length === 0)
    return { titular: x.dividir ? 'Elige quiénes estaban' : 'Elige a quién', detalle };
  const varios = x.personas.length > 1;
  const monto = x.dividir ? x.otros : x.total;
  return {
    titular: monto
      ? `${nombrarGente(x.personas)} te ${varios ? 'deben' : 'debe'} ${monto}`
      : 'Revisa cuánto le toca a cada uno',
    detalle: x.dividir ? [`Total ${x.total}`, detalle].filter(Boolean).join(' · ') : detalle,
  };
}

/** Un recordatorio amable, para mandarlo por donde la persona quiera. */
export function recordatorio(x: {
  nombre: string;
  monto: string;
  /** El día en que quedó en pagar. */
  fecha: Fecha | null;
  hoy: Fecha;
}): string {
  const primero = x.nombre.trim().split(/\s+/)[0] ?? x.nombre;
  const cuando = !x.fecha
    ? ''
    : x.fecha < x.hoy
      ? `, que eran para el ${fechas.corta(x.fecha, x.hoy)}`
      : x.fecha === x.hoy
        ? ' para hoy'
        : ` para el ${fechas.corta(x.fecha, x.hoy)}`;
  const pide =
    x.fecha && x.fecha >= x.hoy ? '¿Todo bien con eso?' : '¿Me los puedes pasar esta semana?';
  return `Hola, ${primero}. Te recuerdo los ${x.monto} que tenemos pendientes${cuando}. ${pide} Gracias.`;
}
