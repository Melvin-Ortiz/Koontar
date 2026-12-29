// Reparto de una cuenta entre varias personas, en centavos exactos.
import { aCentavos, deCentavos, leerEntrada, type TextoMonto } from '@koontar/core';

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
