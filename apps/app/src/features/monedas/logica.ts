// Cuánto dinero hay en cada moneda y cuánto es todo junto en la que la persona elija.
import { aCentavos, comparar, convertir, esCero, sumar, type TextoMonto } from '@koontar/core';

import type { TipoCuenta } from '@/lib/tipos';

/** Dinero que se tiene: ni deudas ni bienes ni lo que está en manos de otros. */
const DINERO: readonly TipoCuenta[] = ['efectivo', 'banco', 'ahorro', 'certificado', 'inversion'];

export type EnMoneda = { moneda: string; total: TextoMonto; cuentas: number };

export function porMoneda(
  cuentas: readonly { tipo: TipoCuenta; moneda: string; valor: TextoMonto }[],
  base: string,
): EnMoneda[] {
  const grupos = new Map<string, TextoMonto[]>();
  for (const c of cuentas) {
    if (!DINERO.includes(c.tipo)) continue;
    grupos.set(c.moneda, [...(grupos.get(c.moneda) ?? []), String(c.valor)]);
  }
  return [...grupos]
    .map(([moneda, montos]) => ({ moneda, total: sumar(montos), cuentas: montos.length }))
    .sort((a, b) =>
      a.moneda === base ? -1 : b.moneda === base ? 1 : a.moneda.localeCompare(b.moneda),
    );
}

/** El total en `destino`, y las monedas que no entraron por no tener tasa. */
export function totalEn(
  lista: readonly EnMoneda[],
  destino: string,
  tasaDe: (m: string) => string | null,
): { total: TextoMonto; sinTasa: string[] } {
  const hacia = tasaDe(destino);
  const sinTasa: string[] = [];
  let total = 0n;
  for (const x of lista) {
    if (esCero(x.total)) continue;
    const de = tasaDe(x.moneda);
    if (x.moneda !== destino && (!de || !hacia)) sinTasa.push(x.moneda);
    else total += aCentavos(x.moneda === destino ? x.total : convertir(x.total, de!, hacia!));
  }
  const s = total < 0n ? '-' : '';
  const abs = (total < 0n ? -total : total).toString().padStart(3, '0');
  return { total: `${s}${abs.slice(0, -2)}.${abs.slice(-2)}`, sinTasa };
}

/** "1 US$ = RD$ 61.05", siempre desde la que vale más para que se lea. */
export function tasaLegible(
  a: string,
  b: string,
  tasaDe: (m: string) => string | null,
): { de: string; a: string; monto: TextoMonto } | null {
  const x = tasaDe(a);
  const y = tasaDe(b);
  if (!x || !y || a === b) return null;
  const directo = convertir('1', x, y);
  return comparar(directo, '1') >= 0
    ? { de: a, a: b, monto: directo }
    : { de: b, a, monto: convertir('1', y, x) };
}

/**
 * Montos redondos que se ven en una tienda. `tasa`: cuánto vale la otra moneda en esta; con una de
 * 61, lo útil son los 500, no los 5.
 */
export function redondosPara(tasa: string): TextoMonto[] {
  const t = Math.max(1, Number(tasa));
  const base = 10 ** Math.round(Math.log10(t * 5));
  return [1, 2, 5, 10, 20, 50].map((k) => String(k * base));
}
