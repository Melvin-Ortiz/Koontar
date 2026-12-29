// De una factura a un gasto. Primero el código QR de la factura electrónica (trae el monto y
// el NCF exactos); si no hay, el texto que se reconoce en la foto. Lógica pura.
import { aCentavos, comparar, deCentavos, type Fecha, type TextoMonto } from '@koontar/core';

import type { Trozo } from '../importar/lectura/tipos';
import { completarFecha, fechaAlInicio, normal } from '../importar/lectura/valores';

import { leerDinero } from './texto';

export type Factura = {
  comercio: string | null;
  rnc: string | null;
  ncf: string | null;
  fecha: Fecha | null;
  total: TextoMonto | null;
  itbis: TextoMonto | null;
  moneda: 'DOP' | 'USD';
  /** Cuánto se puede confiar en el total. */
  seguro: boolean;
  deQr: boolean;
};

const RE_NCF = /\b(E\d{12}|B\d{10})\b/;
const soloDigitos = (t: string | null | undefined) => (t ?? '').replace(/\D/g, '');

/**
 * El QR de una factura electrónica de la DGII. Dos formas, según el informe técnico e-CF:
 * …/ConsultaTimbre (con fecha) y …/ConsultaTimbreFC (consumo de menos de RD$250,000, sin fecha).
 */
export function leerQrFactura(texto: string, hoy: Fecha): Factura | null {
  let u: URL;
  try {
    u = new URL(texto.trim());
  } catch {
    return null;
  }
  if (!/(?:^|\.)dgii\.gov\.do$/i.test(u.hostname) || !/consultatimbre/i.test(u.pathname))
    return null;
  const q = new Map([...u.searchParams].map(([k, v]) => [k.toLowerCase(), v.trim()]));
  const total = leerDinero(q.get('montototal') ?? '');
  const ncf = RE_NCF.exec((q.get('encf') ?? '').toUpperCase())?.[1] ?? null;
  if (!total || !ncf) return null;
  const rnc = soloDigitos(q.get('rncemisor'));
  const f = fechaAlInicio(q.get('fechaemision') ?? '', 'dma');
  const fecha = f ? completarFecha(f.fecha, hoy) : null;
  return {
    comercio: null,
    rnc: rnc.length === 9 || rnc.length === 11 ? rnc : null,
    ncf,
    fecha: fecha && fecha <= hoy ? fecha : null,
    total: total.monto,
    itbis: null,
    moneda: 'DOP',
    seguro: true,
    deQr: true,
  };
}

/** Los pedazos reconocidos en renglones de texto, de arriba abajo. */
export function renglonesDe(trozos: readonly Trozo[]): string[] {
  const orden = [...trozos].sort((a, b) => a.pagina - b.pagina || a.y - b.y);
  const filas: { y: number; alto: number; pagina: number; t: Trozo[] }[] = [];
  for (const t of orden) {
    const f = filas.at(-1);
    if (f && f.pagina === t.pagina && Math.abs(t.y - f.y) <= Math.max(f.alto, t.alto) * 0.6)
      f.t.push(t);
    else filas.push({ y: t.y, alto: t.alto, pagina: t.pagina, t: [t] });
  }
  return filas.map((f) =>
    f.t
      .sort((a, b) => a.x - b.x)
      .map((x) => x.texto)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

const RE_MONTO_FINAL =
  /((?:RD\$|US\$|\$)?\s?\d{1,3}(?:,\d{3})*\.\d{2}|(?:RD\$|US\$|\$)\s?\d[\d,]*)\s*[A-Z*]{0,2}$/;
const montoFinal = (r: string) => {
  const g = RE_MONTO_FINAL.exec(r.trim());
  return g ? leerDinero(g[1]!) : null;
};
const RE_NO_NOMBRE =
  /\brnc\b|\bncf\b|\btel|telefono|factura|comprobante|fecha|direccion|\bav\b|avenida|calle|\bc\/|cliente|cajer|caja|hora|recibo|ticket|bienvenid|gracias|www|http|@|sucursal|no\.|numero|consumidor|santo domingo|copia|original|valida|vence/;

export function leerTextoFactura(renglones: readonly string[], hoy: Fecha): Factura | null {
  const n = renglones.map(normal);
  const todo = renglones.join('\n');

  // El total: el renglón que lo dice, o el mayor entre los que lo dicen.
  const buscar = (re: RegExp, no?: RegExp) => {
    const salida: TextoMonto[] = [];
    n.forEach((t, i) => {
      if (!re.test(t) || no?.test(t)) return;
      const m =
        montoFinal(renglones[i]!) ?? (/\d/.test(t) ? null : montoFinal(renglones[i + 1] ?? ''));
      if (m) salida.push(m.monto);
    });
    return salida.sort((a, b) => -comparar(a, b))[0] ?? null;
  };
  const SUB =
    /sub ?-?total|total (?:de )?(?:itbis|desc|art|items|gravad|exent|ahorr|puntos)|descuento|cambio|devuelta|efectivo/;
  const total =
    buscar(
      /\b(?:total (?:a pagar|general|neto|rd|dop|factura)|monto total|neto a pagar|gran total)\b/,
      SUB,
    ) ??
    buscar(/\btotal\b/, SUB) ??
    buscar(/\b(?:a pagar|importe)\b/, SUB);
  const itbis = buscar(/\bi\.?t\.?b\.?i\.?s\b|\bitebis\b|\bimpuesto\b/, /sin itbis|exento|\bley\b/);
  const subtotal = buscar(/sub ?-?total|total gravad/);
  const propina = buscar(/propina|10 ?% ?ley|\bley\b|servicio 10/);
  const pagado = buscar(
    /tarjeta|visa|mastercard|efectivo|pagado|debito|credito/,
    /cambio|devuelta/,
  );

  const rnc = (() => {
    for (const t of renglones) {
      const g = /\bR\.?\s?N\.?\s?C\.?\s*[:.#-]*\s*([\d][\d\s-]{7,14}\d)/i.exec(t);
      const d = soloDigitos(g?.[1]);
      if (d.length === 9 || d.length === 11) return d;
    }
    return null;
  })();
  const ncf = (() => {
    // El reconocimiento confunde O con 0 y I con 1 dentro del NCF.
    const g = /\b([EB8])\s?([\dOIl]{2})\s?([\dOIl]{8,10})\b/.exec(
      todo.replace(/N\.?C\.?F\.?\s*[:.]*/gi, 'NCF '),
    );
    if (!g || (g[1] === '8' && !/ncf/i.test(todo))) return null;
    const cuerpo = `${g[2]}${g[3]}`.replace(/O/g, '0').replace(/[Il]/g, '1');
    const letra = g[1] === '8' ? 'B' : g[1]!;
    return RE_NCF.exec(`${letra}${cuerpo}`)?.[1] ?? null;
  })();
  const fecha = (() => {
    for (const [i, t] of renglones.entries()) {
      if (/vence|valid[ao]|vencimiento/.test(n[i]!)) continue;
      for (const g of t.matchAll(
        /\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4}|\d{1,2}[ -](?:de )?[a-z]{3,10}\.?[ -](?:de )?\d{4}/gi,
      )) {
        const f = fechaAlInicio(g[0], 'dma');
        const x = f && completarFecha(f.fecha, hoy);
        if (x && x <= hoy && x > `${Number(hoy.slice(0, 4)) - 3}`) return x;
      }
    }
    return null;
  })();
  const comercio = (() => {
    for (const [i, t] of renglones.slice(0, 8).entries()) {
      const letras = t.replace(/[^\p{L}]/gu, '').length;
      if (letras < 4 || letras < t.replace(/\s/g, '').length * 0.6 || RE_NO_NOMBRE.test(n[i]!))
        continue;
      return t.replace(/^[^\p{L}\d]+|[^\p{L}\d.)]+$/gu, '').slice(0, 60);
    }
    return null;
  })();

  if (!total && !ncf && !rnc) return null;
  const c = (m: TextoMonto | null) => (m ? aCentavos(m) : 0n);
  const suma = c(subtotal) + c(itbis) + c(propina);
  const casi = (a: bigint, b: bigint) => (a > b ? a - b : b - a) <= 100n;
  const seguro =
    total !== null &&
    ((subtotal !== null && (casi(suma, c(total)) || casi(c(subtotal) + c(itbis), c(total)))) ||
      (pagado !== null && casi(c(pagado), c(total))));
  return {
    comercio,
    rnc,
    ncf,
    fecha,
    total,
    itbis: itbis && total && comparar(itbis, total) < 0 ? itbis : null,
    moneda: /US\$|\bUSD\b/.test(todo) && !/RD\$/.test(todo) ? 'USD' : 'DOP',
    seguro,
    deQr: false,
  };
}

/** Junta el QR (exacto) con lo que se leyó en la foto (el nombre, el ITBIS). */
export function juntarFactura(qr: Factura | null, texto: Factura | null): Factura | null {
  if (!qr) return texto;
  if (!texto) return qr;
  return {
    ...qr,
    comercio: texto.comercio,
    fecha: qr.fecha ?? texto.fecha,
    itbis:
      texto.itbis && comparar(texto.itbis, qr.total ?? deCentavos(0n)) < 0 ? texto.itbis : null,
  };
}

/** ¿Lo reconocido parece una factura y no un estado de cuenta? */
export function pareceFactura(renglones: readonly string[]): boolean {
  const t = normal(renglones.join(' '));
  if (/estado de cuenta|balance (?:anterior|inicial)|saldo anterior|fecha de corte/.test(t))
    return false;
  return /\bncf\b|\bitbis\b|sub ?total|\btotal\b|factura|consumidor final|comprobante/.test(t);
}
