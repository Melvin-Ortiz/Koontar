// Piezas comunes para entender textos: dejar un correo en texto corrido y leer dinero.
import type { TextoMonto } from '@koontar/core';

import { leerMontoCelda } from '../importar/lectura/valores';

/** Un correo (HTML, tablas de Gmail, reenviado) o un SMS en renglones limpios. */
export function limpiarTexto(texto: string): string[] {
  const sinHtml = /<\/?(?:td|tr|div|p|br|table|html|span)\b/i.test(texto)
    ? texto
        .replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<\/?(?:tr|p|div|br|table|li|h\d)\b[^>]*>/gi, '\n')
        .replace(/<\/?td\b[^>]*>/gi, ' | ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
        .replace(/&([aeiou])acute;/gi, (_, v: string) => `${v}\u0301`.normalize('NFC'))
        .replace(/&ntilde;/gi, 'ñ')
    : texto;
  return sinHtml
    .split(/\r?\n/)
    .map((r) =>
      r
        .replace(/^\s*(?:>\s*)+/, '')
        .replace(/[*●•]/g, ' ')
        .replace(/[|\t]+/g, ' | ')
        .replace(/\u00a0/g, ' ')
        .replace(/(?:\|\s*)+/g, '| ')
        .replace(/^\s*\|\s*|\s*\|\s*$/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean);
}

export type Dinero = { monto: TextoMonto; moneda: 'DOP' | 'USD' | 'EUR' | null };

/** "RD$ 1,250.00", "DOP 3,950", "$1,000.00", "US$20". Sin signo. */
export function leerDinero(texto: string): Dinero | null {
  const m = leerMontoCelda(texto.trim().replace(/^RD ?\$\$?/i, 'RD$'));
  if (!m) return null;
  const c = m.centavos < 0n ? -m.centavos : m.centavos;
  if (c === 0n) return null;
  const s = c.toString().padStart(3, '0');
  return { monto: `${s.slice(0, -2)}.${s.slice(-2)}`, moneda: m.moneda };
}
