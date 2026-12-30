// Fechas y montos como los escriben los bancos dominicanos. El dinero nunca pasa por number:
// se lee como texto y se combina en centavos (bigint).
import { aCentavos, deCentavos, fechas, leerEntrada, type Fecha } from '@koontar/core';

import type { FormatoFecha } from '../../movimientos/csv';
import type { MonedaEstado } from './tipos';

/** Minúsculas, sin acentos y con espacios simples, para comparar etiquetas. */
export function normal(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ------------------------------------------------------------------ fechas

const MESES: Record<string, number> = {
  ene: 1,
  jan: 1,
  feb: 2,
  mar: 3,
  abr: 4,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  ago: 8,
  aug: 8,
  sep: 9,
  set: 9,
  oct: 10,
  nov: 11,
  dic: 12,
  dec: 12,
};
const MES =
  '(ene(?:ro)?|jan(?:uary)?|feb(?:rero|ruary)?|mar(?:zo|ch)?|abr(?:il)?|apr(?:il)?|may(?:o)?|jun(?:io|e)?|jul(?:io|y)?|ago(?:sto)?|aug(?:ust)?|sep(?:t|tiembre|tember)?|set(?:iembre)?|oct(?:ubre|ober)?|nov(?:iembre|ember)?|dic(?:iembre)?|dec(?:ember)?)';

/** Tras "18 oct 19 oct" viene otra fecha: ese 19 no es el año. */
const MES_SUELTO = MES.replace('(', '(?:');

/** Una fecha a la que puede faltarle el año ("05NOV", "05/11"). */
export type FechaParcial = { a: number | null; m: number; d: number };

const HORA = String.raw`(?:[ T]+\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?(?: ?[ap]\.? ?m\.?)?)?`;
const FORMAS: { re: RegExp; leer: (g: RegExpExecArray, f: FormatoFecha) => FechaParcial }[] = [
  {
    re: new RegExp(String.raw`^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})${HORA}(?=$|[\sZ,])`),
    leer: (g) => ({ a: Number(g[1]), m: Number(g[2]), d: Number(g[3]) }),
  },
  {
    re: new RegExp(String.raw`^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})${HORA}(?=$|[\s,])`),
    leer: (g, f) => {
      const a = g[3]!.length === 2 ? 2000 + Number(g[3]) : Number(g[3]);
      return f === 'mda'
        ? { a, m: Number(g[1]), d: Number(g[2]) }
        : { a, m: Number(g[2]), d: Number(g[1]) };
    },
  },
  {
    // 5 de noviembre de 2026 · 05-NOV-26 · 05NOV26 · 05 NOV · 05NOV
    re: new RegExp(
      String.raw`^(\d{1,2})(?: de |[ /.-])?${MES}\.?(?:(?: de(?:l)? |, |[ ,/.-]|)(\d{4}|\d{2})(?!\d|[.,:/]\d| ${MES_SUELTO}))?(?=$|[\s,])`,
      'i',
    ),
    leer: (g) => ({
      a: g[3] ? (g[3].length === 2 ? 2000 + Number(g[3]) : Number(g[3])) : null,
      m: MESES[g[2]!.slice(0, 3).toLowerCase()]!,
      d: Number(g[1]),
    }),
  },
  {
    // NOV 05, 2026 · Nov 5
    re: new RegExp(String.raw`^${MES}\.? (\d{1,2})(?:,? (\d{4}))?(?=$|[\s,])`, 'i'),
    leer: (g) => ({
      a: g[3] ? Number(g[3]) : null,
      m: MESES[g[1]!.slice(0, 3).toLowerCase()]!,
      d: Number(g[2]),
    }),
  },
  {
    // 05/11 sin año. Solo con barra: "05-11" o "05.11" pueden ser cualquier cosa.
    re: /^(\d{2})\/(\d{2})(?=$|\s)/,
    leer: (g, f) =>
      f === 'mda'
        ? { a: null, m: Number(g[1]), d: Number(g[2]) }
        : { a: null, m: Number(g[2]), d: Number(g[1]) },
  },
];

/** La fecha con la que empieza un texto y lo que queda después, o null. */
export function fechaAlInicio(
  texto: string,
  formato: FormatoFecha = 'dma',
): { fecha: FechaParcial; resto: string } | null {
  const s = texto
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  for (const { re, leer } of FORMAS) {
    const g = re.exec(s);
    if (!g) continue;
    const f = leer(g, formato);
    if (f.m < 1 || f.m > 12 || f.d < 1 || f.d > 31) continue;
    if (f.a !== null && (f.a < 1990 || f.a > 2100)) continue;
    if (!fechas.esFecha(fechas.crear(f.a ?? 2024, f.m, f.d))) continue;
    return { fecha: f, resto: texto.trim().slice(g[0].length).trim() };
  }
  return null;
}

/** Texto que es solo una fecha. */
export function soloFecha(texto: string, formato: FormatoFecha = 'dma'): FechaParcial | null {
  const r = fechaAlInicio(texto, formato);
  return r && r.resto === '' ? r.fecha : null;
}

/**
 * Completa el año que falta: el más reciente que no se pase de la fecha del corte (con una
 * semana de holgura). Así un estado del 7 de enero pone "20DIC" en el año anterior.
 */
export function completarFecha(p: FechaParcial, referencia: Fecha | null): Fecha | null {
  const armar = (a: number) => {
    const f = fechas.crear(a, p.m, p.d);
    return fechas.esFecha(f) ? f : null;
  };
  if (p.a !== null) return armar(p.a);
  if (!referencia) return null;
  const tope = fechas.sumarDias(referencia, 7);
  const a = Number(tope.slice(0, 4));
  const f = armar(a);
  if (f && f <= tope) return f;
  return armar(a - 1);
}

const RE_MES_SUELTO = new RegExp(String.raw`^${MES}\.?(?: de |[ ,/-]+)(\d{4})$`, 'i');

/** "16 oct - 15 nov 2026", "31OCT26 a 30NOV26", "01/11/2026 al 30/11/2026", "Noviembre 2026". */
export function leerPeriodo(
  texto: string,
  formato: FormatoFecha = 'dma',
): { desde: Fecha; hasta: Fecha } | null {
  const s = normal(texto).replace(/^(?:del? |desde:? )/, '');
  const mes = RE_MES_SUELTO.exec(s);
  if (mes) {
    const desde = fechas.crear(Number(mes[2]), MESES[mes[1]!.slice(0, 3)]!, 1);
    return { desde, hasta: fechas.finDeMes(desde) };
  }
  const ini = fechaAlInicio(s, formato);
  if (!ini) return null;
  const sep = /^(?:-|–|al?\b|hasta(?: el)?:?|,? ?hasta:?)\s*/.exec(ini.resto);
  if (!sep) return null;
  const fin = fechaAlInicio(ini.resto.slice(sep[0].length), formato);
  if (!fin || fin.fecha.a === null) return null;
  const hasta = completarFecha(fin.fecha, null);
  if (!hasta) return null;
  const desde = completarFecha(ini.fecha, hasta);
  return desde && desde <= hasta ? { desde, hasta } : null;
}

// ------------------------------------------------------------------ montos

const MONEDA = String.raw`(?:RD\$|US\$|U\$S|DOP|USD|EUR|€|\$)`;
const NUMERO = String.raw`(?:\d{1,3}(?:,\d{3})+\.\d{2}|\d{1,3}(?:\.\d{3})+,\d{2}|\d+[.,]\d{2})`;
const RE_MONTO = new RegExp(
  String.raw`^(\()?\s*([+-])?\s*(${MONEDA})?\s*([+-])?\s*(${NUMERO})\s*(\))?\s*(\+|-|CR|DB|DR|cr|db|dr)?\s*(${MONEDA})?$`,
);
const RE_MONTO_AL_FINAL = new RegExp(
  String.raw`\s((?:[+-]\s?)?(?:${MONEDA}\s?)?[+-]?${NUMERO}(?:\s?(?:-|CR|DB))?)$`,
);

export type MontoLeido = {
  /** Siempre positivo. */
  centavos: bigint;
  /** Lo que el papel dice: -1, 1, o 0 si no trae signo. */
  signo: -1 | 0 | 1;
  moneda: MonedaEstado | null;
};

export function monedaDe(texto: string): MonedaEstado | null {
  if (/US\$|U\$S|\bUSD\b|d[oó]lar/i.test(texto)) return 'USD';
  if (/RD\$|\bDOP\b|\bpesos?\b/i.test(texto)) return 'DOP';
  if (/€|\bEUR\b|\beuros?\b/i.test(texto)) return 'EUR';
  return null;
}

/** Un monto impreso, con sus dos decimales. "1250" suelto no lo es: puede ser una referencia. */
export function leerMontoImpreso(texto: string): MontoLeido | null {
  // Varios bancos escriben ".85" sin el cero.
  const g = RE_MONTO.exec(texto.trim().replace(/^(\D*)(\.\d\d)(?!\d)/, '$10$2'));
  if (!g) return null;
  const valor = leerEntrada(g[5]!);
  if (valor === null) return null;
  const cola = g[7]?.toUpperCase();
  const signo =
    (g[1] && g[6]) || g[2] === '-' || g[4] === '-' || cola === '-' || cola === 'DB' || cola === 'DR'
      ? -1
      : g[2] === '+' || g[4] === '+' || cola === '+' || cola === 'CR'
        ? 1
        : 0;
  return { centavos: aCentavos(valor), signo, moneda: monedaDe(`${g[3] ?? ''}${g[8] ?? ''}`) };
}

/** Un monto de una celda de hoja de cálculo: aquí "1250" sí es un monto. */
export function leerMontoCelda(texto: string): MontoLeido | null {
  const impreso = leerMontoImpreso(texto);
  if (impreso) return impreso;
  const g =
    /^(\()?\s*([+-])?\s*(?:RD\$|US\$|DOP|USD|\$)?\s*([+-])?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\d+,\d)\s*(\))?\s*([+-])?$/.exec(
      texto.trim(),
    );
  if (!g) return null;
  // "1250,5" es decimal; "1,250" es mil doscientos cincuenta.
  const numero = redondear(
    /^\d+,\d$/.test(g[4]!) ? g[4]!.replace(',', '.') : g[4]!.replace(/,/g, ''),
  );
  if (numero === null) return null;
  const signo =
    (g[1] && g[5]) || g[2] === '-' || g[3] === '-' || g[6] === '-'
      ? -1
      : g[2] === '+' || g[6] === '+'
        ? 1
        : 0;
  return { centavos: aCentavos(numero), signo, moneda: monedaDe(texto) };
}

/** Texto decimal con los decimales que sea ("1234.5600000000001" de Excel) → dos decimales. */
export function redondear(numero: string): string | null {
  const g = /^(\d{1,15})(?:\.(\d*))?$/.exec(numero);
  if (!g) return null;
  const frac = (g[2] ?? '').padEnd(3, '0');
  const c = BigInt(g[1]! + frac.slice(0, 2)) + (frac[2]! >= '5' ? 1n : 0n);
  return deCentavos(c);
}

/** Separa el monto pegado al final de una descripción ("COMPRA DEMO 500.00"). */
export function separarMontoFinal(texto: string): { antes: string; monto: string } | null {
  const g = RE_MONTO_AL_FINAL.exec(texto);
  return g ? { antes: texto.slice(0, g.index).trim(), monto: g[1]! } : null;
}
