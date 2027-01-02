/**
 * Dinero exacto. Regla del proyecto: un importe nunca pasa por `number` decimal.
 *
 * - En la base, `numeric`; por la red, texto decimal ("1250.50", "-320.00").
 * - En la app, ese texto o un entero de centavos (`bigint`). Toda suma, resta y
 *   comparación se hace con enteros, nunca con floats.
 * - Solo al dibujar se agrupa en miles, y también se hace con texto.
 *
 * Los cálculos financieros con tasas (amortización, intereses) usan enteros de
 * centavos en `number` (seguros hasta 90 billones) y redondean en cada periodo:
 * ver amortizacion.ts.
 */

export type TextoMonto = string;

const PATRON = /^(-?)(\d+)(?:\.(\d+))?$/;

/** Texto decimal → centavos (o la unidad menor de la moneda). Estricto. */
export function aCentavos(texto: TextoMonto, decimales = 2): bigint {
  // El servidor a veces manda numeric como número JSON: se acepta y se pasa a texto.
  const limpio = String(texto).trim();
  const m = PATRON.exec(limpio);
  if (!m) throw new Error(`Monto inválido: "${texto}"`);
  const [, signo, entero = '0', fraccion = ''] = m;
  if (fraccion.length > decimales) {
    // Ceros de más a la derecha son válidos ("10.500" con 2 decimales).
    if (/[^0]/.test(fraccion.slice(decimales))) {
      throw new Error(`Monto con más de ${decimales} decimales: "${texto}"`);
    }
  }
  const frac = fraccion.slice(0, decimales).padEnd(decimales, '0');
  const valor = BigInt(entero + frac);
  return signo === '-' ? -valor : valor;
}

/** Centavos → texto decimal con todos sus decimales ("1250.50"). */
export function deCentavos(centavos: bigint, decimales = 2): TextoMonto {
  const negativo = centavos < 0n;
  const abs = negativo ? -centavos : centavos;
  const s = abs.toString().padStart(decimales + 1, '0');
  const entero = decimales > 0 ? s.slice(0, -decimales) : s;
  const frac = decimales > 0 ? s.slice(-decimales) : '';
  return `${negativo && abs !== 0n ? '-' : ''}${entero}${decimales > 0 ? '.' + frac : ''}`;
}

/** Normaliza un texto decimal (quita ceros sobrantes de formato). */
export function normalizar(texto: TextoMonto, decimales = 2): TextoMonto {
  return deCentavos(aCentavos(texto, decimales), decimales);
}

export function sumar(montos: readonly TextoMonto[], decimales = 2): TextoMonto {
  let total = 0n;
  for (const m of montos) total += aCentavos(m, decimales);
  return deCentavos(total, decimales);
}

export function restar(a: TextoMonto, b: TextoMonto, decimales = 2): TextoMonto {
  return deCentavos(aCentavos(a, decimales) - aCentavos(b, decimales), decimales);
}

export function negar(a: TextoMonto, decimales = 2): TextoMonto {
  return deCentavos(-aCentavos(a, decimales), decimales);
}

export function absoluto(a: TextoMonto, decimales = 2): TextoMonto {
  const c = aCentavos(a, decimales);
  return deCentavos(c < 0n ? -c : c, decimales);
}

export function comparar(a: TextoMonto, b: TextoMonto, decimales = 2): -1 | 0 | 1 {
  const x = aCentavos(a, decimales);
  const y = aCentavos(b, decimales);
  return x < y ? -1 : x > y ? 1 : 0;
}

export function esCero(a: TextoMonto): boolean {
  return aCentavos(a, 4) === 0n;
}

export function esNegativo(a: TextoMonto): boolean {
  return aCentavos(a, 4) < 0n;
}

/** Proporción a/b entre 0 y 1 (para barras y porcentajes, no para guardar). */
export function proporcion(a: TextoMonto, b: TextoMonto): number {
  const y = aCentavos(b, 4);
  if (y === 0n) return 0;
  const x = aCentavos(a, 4);
  // Diez mil partes de resolución bastan para dibujar.
  return Number((x * 10000n) / y) / 10000;
}

/** Multiplica un monto por una tasa decimal en texto ("60.5") y redondea a centavos. */
export function multiplicar(a: TextoMonto, factor: string, decimales = 2): TextoMonto {
  const m = PATRON.exec(factor.trim());
  if (!m) throw new Error(`Factor inválido: "${factor}"`);
  const [, signo, ent = '0', frac = ''] = m;
  const escala = 10n ** BigInt(frac.length);
  const f = BigInt(ent + frac) * (signo === '-' ? -1n : 1n);
  const c = aCentavos(a, decimales) * f;
  // Redondeo a la mitad, alejándose de cero.
  const mitad = escala / 2n;
  const r = c >= 0n ? (c + mitad) / escala : -((-c + mitad) / escala);
  return deCentavos(r, decimales);
}

/**
 * Pasa un monto de una moneda a otra. Las tasas dicen cuánta moneda principal vale una unidad
 * de cada una; el cruce se hace con enteros y redondea a centavos una sola vez, al final.
 */
export function convertir(a: TextoMonto, tasaDe: string, tasaA: string, decimales = 2): TextoMonto {
  const de = PATRON.exec(tasaDe.trim());
  const hacia = PATRON.exec(tasaA.trim());
  if (!de || !hacia) throw new Error(`Tasa inválida: "${tasaDe}" / "${tasaA}"`);
  const entera = (m: RegExpExecArray) => ({
    valor: BigInt((m[2] ?? '0') + (m[3] ?? '')),
    escala: 10n ** BigInt((m[3] ?? '').length),
  });
  const x = entera(de);
  const y = entera(hacia);
  if (y.valor === 0n) throw new Error('Tasa en cero');
  const num = aCentavos(a, decimales) * x.valor * y.escala;
  const den = y.valor * x.escala;
  const abs = num < 0n ? -num : num;
  const r = (abs * 2n + den) / (den * 2n);
  return deCentavos(num < 0n ? -r : r, decimales);
}

/**
 * Lo que la persona escribe en un campo de dinero → texto decimal, o null si no es
 * un monto. Acepta "1,250.50", "1250,5" (coma decimal), "RD$ 300" y espacios.
 */
export function leerEntrada(entrada: string, decimales = 2): TextoMonto | null {
  let s = entrada.replace(/[^\d.,-]/g, '');
  if (s === '' || s === '-') return null;
  const negativo = s.startsWith('-');
  s = s.replace(/-/g, '');
  const ultimaComa = s.lastIndexOf(',');
  const ultimoPunto = s.lastIndexOf('.');
  let entero: string;
  let fraccion = '';
  if (ultimaComa > ultimoPunto) {
    // La coma es decimal si tiene 1 o 2 cifras detrás: "1250,5", "1.250,50".
    const detras = s.length - ultimaComa - 1;
    if (detras > 0 && detras <= decimales) {
      entero = s.slice(0, ultimaComa).replace(/[.,]/g, '');
      fraccion = s.slice(ultimaComa + 1);
    } else {
      entero = s.replace(/[.,]/g, '');
    }
  } else if (ultimoPunto >= 0) {
    const detras = s.length - ultimoPunto - 1;
    if (detras <= decimales) {
      entero = s.slice(0, ultimoPunto).replace(/[.,]/g, '');
      fraccion = s.slice(ultimoPunto + 1);
    } else {
      entero = s.replace(/[.,]/g, '');
    }
  } else {
    entero = s;
  }
  entero = entero.replace(/^0+(?=\d)/, '') || '0';
  if (!/^\d{1,15}$/.test(entero) || !/^\d*$/.test(fraccion)) return null;
  return normalizar(`${negativo ? '-' : ''}${entero}${fraccion ? '.' + fraccion : ''}`, decimales);
}

export type OpcionesFormato = {
  /** Mostrar centavos. Por defecto sí; las cifras grandes de un panel pueden ocultarlos. */
  decimales?: boolean;
  /** "+RD$ 300" en los ingresos. */
  signo?: boolean;
  /** Símbolo de la moneda; por defecto el código. */
  simbolo?: string;
  /** Separadores: por defecto los de es-DO (1,250.50). */
  miles?: string;
  decimal?: string;
};

/** Texto decimal → "RD$ 1,250.50". Sin floats: agrupa el texto. */
export function formatear(monto: TextoMonto, opciones: OpcionesFormato = {}): string {
  const { decimales = true, signo = false, simbolo, miles = ',', decimal = '.' } = opciones;
  const c = aCentavos(monto, 2);
  const negativo = c < 0n;
  let abs = negativo ? -c : c;
  if (!decimales) abs = ((abs + 50n) / 100n) * 100n;
  const texto = deCentavos(abs, 2);
  const [ent = '0', frac = '00'] = texto.split('.');
  const agrupado = ent.replace(/\B(?=(\d{3})+(?!\d))/g, miles);
  const numero = decimales ? `${agrupado}${decimal}${frac}` : agrupado;
  const pre = negativo ? '-' : signo && abs > 0n ? '+' : '';
  return simbolo ? `${pre}${simbolo} ${numero}` : `${pre}${numero}`;
}

/** Formato compacto para ejes de gráficos: 1.2 M, 35 K. Solo para dibujar. */
export function formatearCompacto(monto: TextoMonto, simbolo?: string): string {
  const c = aCentavos(monto, 2);
  const neg = c < 0n;
  const abs = neg ? -c : c;
  const unidades = abs / 100n;
  let texto: string;
  if (unidades >= 999_500n) {
    // Redondeado a la décima. Mil millones se dicen "1,000 M": "MM" aquí se lee como millones.
    const d = (unidades + 50_000n) / 100_000n;
    const m = (d / 10n).toString().replace(/\B(?=(\d{3})+$)/g, ',');
    texto = `${m}${d % 10n ? `.${d % 10n}` : ''} M`;
  } else if (unidades >= 10_000n) {
    texto = `${(unidades + 500n) / 1000n} K`;
  } else {
    texto = formatear(deCentavos(abs, 2), { decimales: false });
  }
  return `${neg ? '-' : ''}${simbolo ? simbolo + ' ' : ''}${texto}`;
}

/**
 * Un monto ya escrito (o una frase con varios), más corto para donde no cabe: "RD$ 1,234,567.00" es "RD$ 1.2 M". De
 * 100,000 para abajo no gana sitio y se queda como está; con los montos ocultos, también.
 */
export function acortarMonto(texto: string): string {
  return texto.replace(/(\d[\d,]*)(\.\d+)?/g, (todo, entero: string) => {
    const n = entero.replace(/,/g, '');
    return n.length < 6 ? todo : formatearCompacto(n).replace(' ', '\u00A0');
  });
}
