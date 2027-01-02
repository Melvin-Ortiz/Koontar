// De las palabras de un papel a sus datos: facturas con o sin comprobante, recibos, cotizaciones,
// cuentas por pagar, volantes de nómina y listas. Cada comercio ordena y nombra las cosas a su
// manera, así que no se confía en una etiqueta sola: se juntan todas las cifras y manda el total
// que cuadra con las demás (subtotal + ITBIS + propina, artículos, lo pagado). Lógica pura.
import { deCentavos, type Fecha, type TextoMonto } from '@koontar/core';

import type { Trozo } from '../importar/lectura/tipos';
import { completarFecha, fechaAlInicio, normal } from '../importar/lectura/valores';

export type Renglon = {
  texto: string;
  /** Alto de la letra, comparable dentro del mismo papel. */
  alto: number;
  trozos: readonly { texto: string; x: number; ancho: number; confianza?: number }[];
};

export type Clase =
  /** Ya pagada, con o sin comprobante fiscal. */
  | 'factura'
  /** Dice hasta cuándo se puede pagar: luz, teléfono, una factura a crédito. */
  | 'por_pagar'
  | 'recibo'
  | 'cotizacion'
  /** Nota de crédito: el dinero vuelve. */
  | 'devolucion'
  | 'nomina';

export type Articulo = { nombre: string; monto: TextoMonto };

export type Papel = {
  clase: Clase;
  comercio: string | null;
  /** "Por concepto de…", en recibos. */
  concepto: string | null;
  rnc: string | null;
  ncf: string | null;
  fecha: Fecha | null;
  vence: Fecha | null;
  total: TextoMonto | null;
  itbis: TextoMonto | null;
  propina: TextoMonto | null;
  articulos: Articulo[];
  /** De qué es, dicho con una palabra de todos los días: "luz", "gasolina". */
  giro: string | null;
  moneda: 'DOP' | 'USD' | 'EUR';
  pago: { forma: 'efectivo' | 'tarjeta' | 'transferencia'; ultimos4: string | null } | null;
  /** El total cuadra con otras cifras del mismo papel, o se leyó muy claro junto a su nombre. */
  seguro: boolean;
};

// ------------------------------------------------------------------ renglones

/** Los pedazos reconocidos en renglones, de arriba abajo y de izquierda a derecha. */
export function renglonesCon(trozos: readonly Trozo[]): Renglon[] {
  const orden = [...trozos].sort((a, b) => a.pagina - b.pagina || a.y - b.y);
  const filas: { y: number; alto: number; pagina: number; t: Trozo[] }[] = [];
  for (const t of orden) {
    // Un renglón arrugado o visto de lado sube y baja: se compara con su vecino más cercano.
    const f = filas.at(-1);
    const vecino = f?.t.reduce((a, b) => (Math.abs(b.x - t.x) < Math.abs(a.x - t.x) ? b : a));
    if (
      f &&
      vecino &&
      f.pagina === t.pagina &&
      Math.abs(t.y - f.y) <= Math.max(f.alto, t.alto) * 0.75 &&
      Math.abs(t.y - vecino.y) <= Math.max(vecino.alto, t.alto) * 0.6
    ) {
      f.t.push(t);
      f.y = f.t.reduce((s, x) => s + x.y, 0) / f.t.length;
    } else filas.push({ y: t.y, alto: t.alto, pagina: t.pagina, t: [t] });
  }
  return filas.map((f) => {
    const t = f.t.sort((a, b) => a.x - b.x);
    const altos = t.map((x) => x.alto).sort((a, b) => a - b);
    return {
      texto: t
        .map((x) => x.texto)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
      alto: altos[Math.floor(altos.length / 2)]!,
      trozos: t.map(({ texto, x, ancho, confianza }) => ({ texto, x, ancho, confianza })),
    };
  });
}

/** Renglones que llegan como texto: cada palabra, en su posición dentro del renglón. */
export const renglonesDeTexto = (textos: readonly string[]): Renglon[] =>
  textos.map((texto) => {
    let x = 0;
    return {
      texto: texto.replace(/\s+/g, ' ').trim(),
      alto: 10,
      trozos: texto.split(/\s+/).flatMap((p) => {
        if (!p) return [];
        const t = { texto: p, x, ancho: p.length };
        x += p.length + 1;
        return [t];
      }),
    };
  });

// ------------------------------------------------------------------ cifras

type Cifra = {
  c: bigint;
  /** Trae centavos o signo de dinero: un "2" suelto puede ser una cantidad. */
  clara: boolean;
  moneda: Papel['moneda'] | null;
  signo: -1 | 0 | 1;
  /** Desde qué palabra hasta cuál. */
  desde: number;
  hasta: number;
};

const SIGNO = String.raw`(?:RD\$|US\$|U\$S|\$|€|DOP|USD|EUR)`;
const RE_CIFRA = new RegExp(
  String.raw`^[(:=*]*([+-]?)(${SIGNO})?([+-]?)(\d[\d.,]*\d|\d)(${SIGNO}|[EGTNAX*]{1,2}\d?|[-+)])?[.,;:)*]*$`,
  'i',
);

/** "1,846.50", "1.846,50", "1846.5", "1,846,50": en centavos, y si traía decimales. */
function valorDe(n: string): { c: bigint; decimales: boolean } | null {
  const g =
    /^(\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+|\d+)[.,](\d{2})$/.exec(n) ??
    /^(\d{1,3}(?:,\d{3})+|\d+)\.(\d)$/.exec(n);
  if (g)
    return {
      c: BigInt(g[1]!.replace(/[.,]/g, '')) * 100n + BigInt(g[2]!.padEnd(2, '0')),
      decimales: true,
    };
  // Con punto y tres cifras ("5.461") es una cantidad: galones, libras.
  if (/^\d{1,3}(?:,\d{3})+$/.test(n) || /^\d{1,7}$/.test(n))
    return { c: BigInt(n.replace(/,/g, '')) * 100n, decimales: false };
  return null;
}

function cifrasDe(palabras: readonly string[]): Cifra[] {
  const r: Cifra[] = [];
  for (let i = 0; i < palabras.length; i++) {
    let p = palabras[i]!;
    const desde = i;
    // "RD$ 1,846.50": el signo llegó suelto.
    const suelto = new RegExp(`^[(:=]*[+-]?${SIGNO}[.:]?$`, 'i').test(p);
    if (suelto && palabras[i + 1]) p = p.replace(/[.:]$/, '') + palabras[++i]!;
    // "1, 846.50" y "1,846. 50": un hueco partió el número.
    if (/\d[.,]$/.test(p) && /^\d{2,3}(?:[.,]\d+)*$/.test(palabras[i + 1] ?? ''))
      p += palabras[++i]!;
    const g = RE_CIFRA.exec(p);
    const v = g && valorDe(g[4]!);
    if (!v || (v.c === 0n && !v.decimales)) continue;
    const signo = (g[1] || g[3] || (/^[-+]$/.test(g[5] ?? '') ? g[5] : '')) as string;
    const m = `${g[2] ?? ''}${g[5] ?? ''}`.toUpperCase();
    r.push({
      c: v.c,
      clara: v.decimales || !!g[2],
      moneda: /US|U\$S/.test(m) ? 'USD' : /€|EUR/.test(m) ? 'EUR' : /RD|DOP/.test(m) ? 'DOP' : null,
      signo: signo === '-' ? -1 : signo === '+' ? 1 : 0,
      desde,
      hasta: i,
    });
  }
  return r;
}

/** Con qué claridad se leyó esa cifra, de 0 a 100. En un PDF o un texto no hay duda. */
function claridad(filas: readonly Renglon[], c: bigint): number {
  const cifras = [String(c), ...(c % 100n === 0n ? [String(c / 100n)] : [])];
  const vistas = filas.flatMap((f) =>
    f.trozos.flatMap((t) =>
      cifras.includes(t.texto.replace(/\D/g, '')) ? [t.confianza ?? 100] : [],
    ),
  );
  return vistas.length > 0 ? Math.max(...vistas) : 100;
}
/** Una foto movida confunde los números entre sí; lo escrito a mano, el 1 con el 7. */
const CLARA = 90;

// ------------------------------------------------------------------ etiquetas

type Etiqueta =
  | 'total'
  | 'subtotal'
  | 'gravado'
  | 'exento'
  | 'itbis'
  | 'propina'
  | 'descuento'
  | 'envio'
  | 'pagado'
  | 'devuelta'
  | 'nada';

const ITBIS = String.raw`\b[i1l]\.?\s?t\.?\s?[b8]\.?\s?[i1l]?\.?\s?s\b|\bitebis\b|\bitbi\b`;
const RE_ITBIS = new RegExp(ITBIS);
// El orden importa: "total ITBIS" es el ITBIS, y "total de artículos 7" no es dinero.
const ETIQUETAS: [Etiqueta, RegExp][] = [
  [
    'nada',
    /total (?:de )?(?:ingresos|deducciones|descuentos de ley)|total (?:de )?(?:art|item|prod|unid|piez|punto|linea|bulto|galon|hora)|cant(?:idad)? |balance anterior|saldo anterior|lectura|consumo (?:kwh|m3)|disponible|acumulad|referencia|autoriz|\baprob|\blote\b|limite de credito/,
  ],
  ['devuelta', /\bcambio\b(?! de )|devuelta|\bvuelto\b|devolver/],
  ['descuento', /descuento|\bdesc(?:to)?\b|\bdcto\b|rebaja|ahorr|bonific/],
  ['subtotal', /sub\s?[-.]?\s?total|\bsubtot|total bruto|valor bruto|monto bruto|base imponible/],
  ['exento', /exent|no gravad/],
  ['propina', /propina|\d ?% ?(?:de )?(?:ley|serv)|\bley\b|\bservicio (?:10|legal)|\bserv\. ?10/],
  [
    'itbis',
    new RegExp(`${ITBIS}|\\bimpuestos?\\b|\\bimp\\.|\\biva\\b|\\btax\\b|\\bcdt\\b|\\bisc\\b`),
  ],
  ['gravado', /gravad/],
  ['nada', /retenc|retenid|\bmora\b|atras/],
  ['envio', /\benvio\b|delivery|\bflete\b|entrega a domicilio|otros cargos|cargo por|recargo/],
  [
    'total',
    /\btotal\b|neto a (?:pagar|recibir|cobrar)|\ba pagar\b|\bimporte\b|(?:la )?(?:suma|cantidad) de\b|\bvalor pagado\b|monto (?:pagado|recibido|de la venta)|\bmonto\b|\bvalor\b|\btota[l1i]{1,2}\b/,
  ],
  [
    'pagado',
    /efectivo|tarjeta|\btarj|\bvisa\b|master ?card|\bamex\b|american express|\bpagado\b|\bpago\b|\brecibido\b|\bcash\b|transferencia|cheque|\babono\b|debito|credito/,
  ],
];
const etiquetaDe = (t: string): Etiqueta | null =>
  ETIQUETAS.find(([, re]) => re.test(t))?.[0] ?? null;

/** Qué tan claro dice ese renglón que es el total final. */
const rango = (t: string) =>
  /neto a (?:pagar|recibir|cobrar)/.test(t)
    ? 4
    : /total (?:a pagar|general|neto|final|factura|venta|facturado|pagado|rd|dop|us)|(?:monto|valor|importe|gran) total|(?:la )?suma de|cantidad de/.test(
          t,
        )
      ? 3
      : /\btota[l1i]{1,2}\b/.test(t)
        ? 2
        : 1;

type Dicho = { que: Etiqueta; c: bigint; clara: boolean; fila: number; rango: number };

/** Cada cifra con lo que tiene delante en su renglón (o encima, si el renglón es solo la cifra). */
function dichosDe(filas: readonly Fila[]): Dicho[] {
  const r: Dicho[] = [];
  const poner = (que: Etiqueta, x: Cifra, fila: number, t: string) =>
    r.push({
      que,
      c: x.c,
      clara: x.clara,
      fila,
      rango: que !== 'itbis' ? rango(t) : !RE_ITBIS.test(t) ? 1 : /total/.test(t) ? 3 : 2,
    });
  filas.forEach((f, i) => {
    let hasta = 0;
    for (const x of f.cifras) {
      const junto = normal(f.palabras.slice(hasta, x.desde).join(' '));
      const todo = normal(f.palabras.slice(0, x.desde).join(' '));
      hasta = x.hasta + 1;
      // "Recibo de pago No. 0087" es un número de papel, no dinero.
      if (!x.clara && /(?:\b(?:no|num|nro|numero|ref)\.?|#)\s*$/.test(junto)) continue;
      const que = etiquetaDe(junto) ?? etiquetaDe(todo);
      if (que) poner(que, x, i, etiquetaDe(junto) ? junto : todo);
    }
    // La etiqueta sola y la cifra en el renglón de abajo, también suelta.
    const abajo = filas[i + 1];
    if (f.cifras.length === 0 && abajo && abajo.cifras.length > 0) {
      const que = etiquetaDe(f.normal);
      const suelta = abajo.palabras.length <= abajo.cifras.length + 1;
      if (que && que !== 'nada' && suelta) poner(que, abajo.cifras.at(-1)!, i + 1, f.normal);
    }
  });
  return r.filter((x) => x.que !== 'nada');
}

// ------------------------------------------------------------------ el total que cuadra

const casi = (a: bigint, b: bigint) => (a > b ? a - b : b - a) <= 100n;
const suma = (x: readonly bigint[]) => x.reduce((s, y) => s + y, 0n);

/** ¿Las demás cifras del papel dan ese total? */
function cuadra(total: bigint, dichos: readonly Dicho[], articulos: bigint): boolean {
  const de = (que: Etiqueta) => {
    const v = [...new Set(dichos.filter((d) => d.que === que && d.c > 0n).map((d) => d.c))];
    // Dos tasas de ITBIS, o gravado al 18 y al 16: valen por separado o juntas.
    return v.length > 1 ? [...v.slice(0, 4), suma(v)] : v;
  };
  const gravado = de('gravado');
  const exento = de('exento');
  const bases = [
    ...de('subtotal'),
    ...gravado,
    ...exento,
    ...gravado.flatMap((g) => exento.map((e) => g + e)),
    ...(articulos > 0n ? [articulos] : []),
  ];
  const pagado = de('pagado');
  const devuelta = de('devuelta');
  if (pagado.some((p) => casi(p, total) || devuelta.some((d) => casi(p - d, total)))) return true;
  const mas = (que: Etiqueta) => [0n, ...de(que)];
  for (const b of bases)
    for (const i of mas('itbis'))
      for (const p of mas('propina'))
        for (const e of mas('envio'))
          for (const d of mas('descuento')) if (casi(b + i + p + e - d, total)) return true;
  return false;
}

function buscarTotal(filas: readonly Fila[], dichos: readonly Dicho[], articulos: bigint) {
  const totales = dichos.filter((d) => d.que === 'total' && d.c > 0n);
  const mayor = (x: readonly Dicho[]) => x.reduce((m, d) => (d.c > m ? d.c : m), 0n);
  const tope = mayor(totales);
  let mejor = null as { c: bigint; puntos: number; cuadra: boolean } | null;
  for (const d of totales) {
    const si = cuadra(d.c, dichos, articulos);
    const veces = totales.filter((x) => x.fila !== d.fila && x.c === d.c).length;
    const puntos =
      d.rango * 10 + (si ? 15 : 0) + (d.clara ? 6 : 0) + (d.c === tope ? 3 : 0) + (veces ? 4 : 0);
    if (!mejor || puntos >= mejor.puntos) mejor = { c: d.c, puntos, cuadra: si || veces > 0 };
  }
  // El total se leyó mal o no está: la cifra más grande que cuadre con las demás.
  const sueltas = filas.flatMap((f) => f.cifras.filter((x) => x.clara && x.c > 0n).map((x) => x.c));
  if (!mejor?.cuadra) {
    const otra = [...new Set(sueltas)]
      .sort((a, b) => (a < b ? 1 : -1))
      .slice(0, 12)
      .find((c) => c >= (mejor?.c ?? 0n) && c !== articulos && cuadra(c, dichos, articulos));
    if (
      otra &&
      dichos.some((d) => d.que === 'subtotal' || d.que === 'itbis' || d.que === 'gravado')
    )
      return { c: otra, cuadra: true };
  }
  if (mejor) return mejor;
  const pagado = mayor(dichos.filter((d) => d.que === 'pagado'));
  // Se entregaron 1,000 y devolvieron 68: la compra fue de 932.
  const devuelta = mayor(dichos.filter((d) => d.que === 'devuelta'));
  if (pagado > devuelta) return { c: pagado - devuelta, cuadra: pagado - devuelta === articulos };
  const mas = sueltas.reduce((m, c) => (c > m ? c : m), 0n);
  // En un recibo la cifra va sola en su recuadro, con el signo delante.
  return mas > 0n ? { c: mas, cuadra: false } : null;
}

// ------------------------------------------------------------------ los demás datos

type Fila = Renglon & { normal: string; palabras: string[]; cifras: Cifra[] };

const RE_NO_NOMBRE =
  /\brnc\b|\bncf\b|\btels?\b|telefono|factura|comprobante|fecha|direccion|\bav\b|\bave\b|avenida|calle|\bc\/|\besq\b|cliente|\bcaj|\bhora\b|recibo|ticket|bienvenid|gracias|www|http|@|\.com|sucursal|\bno\.|numero|consumidor|santo domingo|copia|original|valid[ao]|vence|cotizacion|proforma|presupuesto|descripcion|cantidad|precio|mesa|mesero|\bkm\b|rep(?:ublica|\.)? dom|\bpagina\b|aprobad|autoriz|terminal|\blote\b|recib[ií]|senor|\bsr(?:es|a)?\b|atendi|vendedor|\bvolante\b|\bperiodo\b|departamento|codigo de seguridad|firma|la suma|concepto|efectivo|\btotal\b/;
const RE_EMPRESA =
  /\bs\.?\s?r\.?\s?l\b|\bs\.?\s?a\.?\s?s?\b$|\be\.?i\.?r\.?l\b|& ?asoc|\bcia\b|\bcomercial\b|\bgrupo\b/;

const limpiarNombre = (t: string) =>
  t
    .replace(/^[^\p{L}\d]+|[^\p{L}\d.)]+$/gu, '')
    .replace(/\s+/g, ' ')
    .slice(0, 60);

/** Lo que va junto en un renglón: un hueco grande separa dos cosas distintas. */
export function partes(f: Renglon): string[] {
  const r: string[][] = [];
  let fin = -Infinity;
  for (const t of f.trozos) {
    if (t.x - fin > f.alto * 2.2) r.push([]);
    r.at(-1)!.push(t.texto);
    fin = t.x + t.ancho;
  }
  return r.map((x) => x.join(' '));
}

function comercioDe(filas: readonly Fila[]): string | null {
  for (const f of filas) {
    const g =
      /^(?:raz[oó]n social(?: del)?(?: emisor)?|nombre comercial|comercio|emisor|proveedor|establecimiento)\s*[:.-]\s*(.{3,})$/i.exec(
        f.texto,
      );
    if (g && !/comprador|cliente/i.test(f.texto)) return limpiarNombre(g[1]!);
  }
  const altos = filas.map((f) => f.alto).sort((a, b) => a - b);
  const medio = altos[Math.floor(altos.length / 2)] ?? 1;
  let mejor = null as { nombre: string; puntos: number } | null;
  for (const [i, f] of filas.slice(0, 9).entries()) {
    // Los renglones de lo comprado ya no son el membrete.
    if (
      i > 0 &&
      f.cifras.some((c) => c.hasta === f.palabras.length - 1) &&
      !RE_NO_NOMBRE.test(f.normal)
    )
      break;
    // Arriba suelen ir dos cosas en el mismo renglón: el nombre y "Factura No. 12".
    for (const [j, texto] of partes(f).entries()) {
      const n = normal(texto);
      const letras = texto.replace(/[^\p{L}]/gu, '').length;
      if (letras < 4 || letras < texto.replace(/\s/g, '').length * 0.6) continue;
      const empresa = RE_EMPRESA.test(n);
      if (RE_NO_NOMBRE.test(n) && !(empresa && !/cliente|senor|\bsr/.test(n))) continue;
      // El nombre va arriba y casi siempre más grande.
      const puntos =
        10 - i * 1.5 - j * 2 + (empresa ? 5 : 0) + Math.min(6, (f.alto / medio - 1) * 8);
      if (!mejor || puntos > mejor.puntos) mejor = { nombre: limpiarNombre(texto), puntos };
    }
  }
  return mejor?.nombre ?? null;
}

/** El dígito que confirma un RNC (9) o una cédula (11): un número mal leído no lo cumple. */
export function rncValido(d: string): boolean {
  if (!/^\d+$/.test(d)) return false;
  if (d.length === 9) {
    const s = [7, 9, 8, 6, 5, 4, 3, 2].reduce((t, p, i) => t + p * Number(d[i]), 0) % 11;
    return Number(d[8]) === (s === 0 ? 2 : s === 1 ? 1 : 11 - s);
  }
  if (d.length !== 11) return false;
  const s = [...d.slice(0, 10)].reduce((t, x, i) => {
    const v = Number(x) * ((i % 2) + 1);
    return t + (v > 9 ? v - 9 : v);
  }, 0);
  return (10 - (s % 10)) % 10 === Number(d[10]);
}

function rncDe(filas: readonly Fila[]): string | null {
  const vistos: string[] = [];
  for (const [i, f] of filas.entries()) {
    const delCliente = /cliente|comprador|senor|receptor/.test(
      `${filas[i - 1]?.normal ?? ''} ${f.normal}`,
    );
    for (const g of f.texto.matchAll(
      /\bR\.?\s?N\.?\s?C\.?[^\d\n]{0,14}((?:\d[\s.-]?){8,10}\d)/gi,
    )) {
      const d = g[1]!.replace(/\D/g, '');
      if ((d.length === 9 || d.length === 11) && !delCliente) vistos.push(d);
    }
  }
  return vistos.find(rncValido) ?? vistos[0] ?? null;
}

const TIPOS_E = ['31', '32', '33', '34', '41', '43', '44', '45', '46', '47'];
const TIPOS_B = ['01', '02', '03', '04', '11', '12', '13', '14', '15', '16', '17'];

export function ncfDe(textos: readonly string[]): string | null {
  const t = textos
    .join('\n')
    .toUpperCase()
    .replace(/E-?\s?N\.?C\.?F\.?|N\.?C\.?F\.?/g, 'NCF');
  const vistos: { ncf: string; conEtiqueta: boolean }[] = [];
  // El lector confunde B con 8 y 13, O con 0, e I o L con 1. Con la etiqueta delante se corrige.
  for (const g of t.matchAll(
    /(NCF[^\n\dEB]{0,12})?\b([EB]|8|13)[\s-]?([\dOIL]{2})[\s-]?([\dOIL]{8,10})(?![\dOIL])/g,
  )) {
    const tipo = g[3]!.replace(/O/g, '0').replace(/[IL]/g, '1');
    const sec = g[4]!.replace(/O/g, '0').replace(/[IL]/g, '1');
    const conEtiqueta = !!g[1];
    if (!/^[EB]$/.test(g[2]!) && !conEtiqueta) continue;
    if (
      g[2] === 'E'
        ? TIPOS_E.includes(tipo) && sec.length === 10
        : TIPOS_B.includes(tipo) && sec.length === 8
    )
      vistos.push({ ncf: `${g[2] === 'E' ? 'E' : 'B'}${tipo}${sec}`, conEtiqueta });
  }
  return (vistos.find((x) => x.conEtiqueta) ?? vistos[0])?.ncf ?? null;
}

const RE_FECHA =
  /\d{4}[/.-]\d{1,2}[/.-]\d{1,2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{1,2}[ /-]?(?:de )?[a-záéíóú]{3,10}\.?[ ,/-]{0,2}(?:del? )?\d{2,4}|[a-z]{3,10}\.? \d{1,2},? \d{4}/gi;
/** "28 / 12 / 2026", "29-12-2607:12" y "Fecha: 28 12 /2026", con la fecha completa y suelta. */
const fechasSeparadas = (t: string) =>
  t
    .replace(/(\d)\s?([/-])\s?(?=\d)/g, '$1$2')
    .replace(/(\d{1,2}[/-]\d{1,2}[/-](?:20)?\d{2})(?=\d{2}:\d{2})/g, '$1 ')
    .replace(/(fecha\W{0,3}\d{1,2})[ /.-]+(\d{1,2})[ /.-]+(?=20\d{2}\b)/gi, '$1/$2/');
const RE_VENCE =
  /vence|vencimiento|limite de pago|fecha limite|pagar antes|pague antes|valid[ao]|hasta/;

function fechasDe(filas: readonly Fila[], hoy: Fecha) {
  let emitida = null as { f: Fecha; puntos: number } | null;
  let vence: Fecha | null = null;
  let ultima = null as Fecha | null;
  const desde = `${Number(hoy.slice(0, 4)) - 3}-01-01`;
  for (const [i, f] of filas.entries()) {
    const antes = filas[i - 1]?.cifras.length === 0 ? (filas[i - 1]?.normal ?? '') : '';
    for (const g of fechasSeparadas(f.texto).matchAll(RE_FECHA)) {
      const leer = (o: 'dma' | 'mda') => {
        const x = fechaAlInicio(g[0], o);
        return x && completarFecha(x.fecha, hoy);
      };
      // Día y mes, como se escribe aquí; si así no puede ser, mes y día.
      let x = leer('dma');
      if (!x || x > hoy) {
        const y = leer('mda');
        if (y && y <= hoy && y >= desde && !RE_VENCE.test(f.normal)) x = y;
      }
      if (!x) continue;
      const delante = normal(f.texto.slice(0, Math.max(0, f.texto.indexOf(g[0].slice(0, 4)))));
      if (RE_VENCE.test(delante || antes) && !/emision/.test(delante)) {
        if (
          /vence|vencimiento|limite|antes/.test(delante || antes) &&
          !/ncf|secuencia/.test(f.normal)
        )
          // Un comprobante dice hasta cuándo vale su número, casi siempre el 31 de diciembre.
          vence ??= x.endsWith('-12-31') ? null : x;
        continue;
      }
      if (x > hoy || x < desde) continue;
      if (!ultima || x > ultima) ultima = x;
      const puntos = /emision|fecha/.test(delante) ? 2 : 1;
      if (!emitida || puntos > emitida.puntos) emitida = { f: x, puntos };
    }
  }
  return { fecha: emitida?.f ?? null, vence, ultima };
}

function pagoDe(filas: readonly Fila[]): Papel['pago'] {
  let ultimos4: string | null = null;
  let tarjeta = false;
  let efectivo = false;
  let transferencia = false;
  for (const [i, f] of filas.entries()) {
    const t = f.normal;
    const g =
      /(?:[x*•#.]{2,}[\s-]*)+(\d{4})\b/.exec(t) ??
      /(?:terminad[ao] en|terminacion|ending(?: in)?)\D{0,4}(\d{4})\b/.exec(t) ??
      /(?:visa|master ?card|amex|tarjeta|tarj\.?)\s*(?:no\.?|#|:|credito|debito|\s)*(\d{4})$/.exec(
        t,
      );
    if (g) ultimos4 ??= g[1]!;
    // Debajo de la marca, con los asteriscos borrosos: solo quedan los cuatro números.
    else if (/^\d{4}$/.test(t) && /visa|master|amex|tarjeta/.test(filas[i - 1]?.normal ?? ''))
      ultimos4 ??= t;
    // "Aceptamos tarjetas" no dice cómo se pagó.
    if (/acept|recibimos/.test(t)) continue;
    if (/\bvisa\b|master ?card|\bamex\b|\btarjeta\b|cardnet|visanet/.test(t)) tarjeta = true;
    if (/\bcambio\b(?! de )|devuelta/.test(t) && f.cifras.some((c) => c.c > 0n)) efectivo = true;
    if (/\befectivo\b|\bcash\b/.test(t) && f.cifras.some((c) => c.c > 0n)) efectivo = true;
    if (/transferencia/.test(t)) transferencia = true;
  }
  if (ultimos4 || (tarjeta && !efectivo)) return { forma: 'tarjeta', ultimos4 };
  if (efectivo) return { forma: 'efectivo', ultimos4: null };
  return transferencia ? { forma: 'transferencia', ultimos4: null } : null;
}

const RE_NO_ARTICULO =
  /\brnc\b|\bncf\b|\btel|factura|fecha|\bhora\b|cliente|\bcaja (?:no|#|:|\d)|cajer|bomba|galon|precio|\bmesa\b|codigo|\bno\.|autoriz|aprob|direccion|periodo|contrato|\bnic\b|lectura|vence|valid/;

/** Lo comprado: los renglones con nombre y monto que van antes de los totales. */
function articulosDe(filas: readonly Fila[], dichos: readonly Dicho[]): Articulo[] {
  const fin = Math.min(
    filas.length,
    ...dichos
      .filter((d) => d.fila > 2 && !['pagado', 'envio', 'devuelta'].includes(d.que))
      .map((d) => d.fila),
  );
  const r: { nombre: string; c: bigint }[] = [];
  let suelto = '';
  // "Efectivo 1,000.00" es cómo se pagó; "Tarjetas de presentación 2,250.00", algo comprado.
  const esPago = (f: Fila) =>
    /devuelta|vuelto/.test(f.normal) ||
    /^(?:pag[oa]d?[oa]? )?(?:en |con )?(?:efectivo|tarjeta(?: de)?(?: credito| debito)?|visa|master ?card|amex|cash|cheque|transferencia|recibido|cambio)[^a-z]*(?:rd|us)?[^a-z]*$/.test(
      f.normal,
    );
  const suyas = filas.slice(0, fin).filter((f) => !esPago(f));
  // En un colmado o un taller los precios van sin centavos: "Arroz 5 lb 200".
  const sinCentavos = !suyas.some((f) => f.cifras.some((c) => c.clara));
  for (const f of suyas) {
    const montos = f.cifras.filter(
      (x) => x.clara || (sinCentavos && x.c >= 500n && x.hasta === f.palabras.length - 1),
    );
    const nombre = limpiarNombre(
      f.palabras
        .filter((_, k) => !montos.some((m) => m.desde <= k && k <= m.hasta))
        .join(' ')
        // Cantidad, código de barras o código del artículo delante del nombre.
        .replace(
          /^(?:[\d.,]+\s*(?:x|un?d?s?|lbs?|kg)?\.?\s+|[\d-]{5,}\s+|[A-Z]{0,3}\d{3,}\s+|x\s+)+/i,
          '',
        )
        .replace(/\s+(?:\d+(?:[.,]\d+)?\s*)?x$|\s+[EGTR*]$/i, ''),
    );
    const letras = nombre.replace(/[^\p{L}]/gu, '').length;
    if (RE_NO_ARTICULO.test(f.normal)) {
      suelto = '';
      continue;
    }
    if (montos.length === 0) {
      suelto = letras >= 3 ? nombre : '';
      continue;
    }
    const c = montos.at(-1)!.c;
    // "2 x 85.00 170.00" debajo del nombre.
    if (letras >= 3) r.push({ nombre, c });
    else if (suelto) r.push({ nombre: suelto, c });
    suelto = '';
  }
  // "Subiotal 22,800", mal leído, es la suma de los de arriba y no un artículo más.
  while (r.length > 2 && r.at(-1)!.c === suma(r.slice(0, -1).map((x) => x.c))) r.pop();
  return r.filter((x) => x.c > 0n).map((x) => ({ nombre: x.nombre, monto: deCentavos(x.c) }));
}

// Un comercio puede llamarse de cualquier modo: lo que vende lo dice el resto del papel.
const GIROS: [string, RegExp][] = [
  ['luz', /electricidad|energia electrica|\bkwh\b/],
  ['agua', /agua potable|acueducto|alcantarillado/],
  ['gasolina', /gasolina|gasoil|combustible|\bgalones\b|\bglp\b/],
  ['internet', /\binternet\b|\bmbps\b|banda ancha|linea movil/],
  ['seguro', /\bpoliza\b|\baseguradora?\b/],
  ['farmacia', /farmacia|\bmedicamentos?\b|\b\d+ ?mg\b/],
  ['colegio', /colegiatura|matricula escolar|mensualidad escolar|\bcolegio\b/],
  ['restaurante', /\bmeser[oa]\b|\bmesa\b|propina|\d ?% (?:de )?ley/],
  ['hotel', /\bhotel\b|\bhabitacion\b|\bcheck ?-?out\b/],
  ['parqueo', /\bparqueo\b|estacionamiento/],
];

function claseDe(todo: string, ncf: string | null, vence: Fecha | null): Clase {
  if (
    /volante de (?:pago|nomina)|comprobante de nomina|neto a (?:recibir|cobrar)|\bsalario\b.*\bafp\b|\bafp\b.*\bsalario\b/.test(
      todo,
    )
  )
    return 'nomina';
  if (ncf?.startsWith('E34') || ncf?.startsWith('B04') || /nota de credito/.test(todo))
    return 'devolucion';
  if (
    !ncf &&
    /cotizacion|pro-?\s?forma|presupuesto|\bestimado de\b|validez de la oferta|\bquot(?:e|ation)\b/.test(
      todo,
    )
  )
    return 'cotizacion';
  const pagada =
    /\bcambio\b(?! de )|devuelta|\baprobada?\b|autorizacion|\bpagad[oa]\b|recibido conforme/.test(
      todo,
    );
  if (
    !pagada &&
    (vence !== null ||
      /condicion(?:es)?(?: de pago)?\s*:?\s*(?:a )?(?:credito|\d+ dias)|factura a credito|fecha limite/.test(
        todo,
      ))
  )
    return 'por_pagar';
  if (
    !ncf &&
    /\brecib[ii] de\b|hemos recibido|recibo de (?:ingreso|pago|dinero|caja|alquiler)|^recibo\b/.test(
      todo,
    )
  )
    return 'recibo';
  return 'factura';
}

function conceptoDe(filas: readonly Fila[]): string | null {
  for (const [i, f] of filas.entries()) {
    const g = /(?:por )?concepto(?: de)?\s*[:.-]?\s*(.*)$/i.exec(f.texto);
    if (!g) continue;
    const t = limpiarNombre(g[1]!.replace(/_+/g, ' ')) || limpiarNombre(filas[i + 1]?.texto ?? '');
    if (t.replace(/[^\p{L}]/gu, '').length >= 3) return t;
  }
  return null;
}

const enFilas = (renglones: readonly Renglon[]): Fila[] =>
  renglones.map((r) => {
    const palabras = r.texto.split(' ').filter(Boolean);
    return { ...r, normal: normal(r.texto), palabras, cifras: cifrasDe(palabras) };
  });

/** Un papel de dinero, o null si no tiene nada que lo diga. */
export function leerPapel(renglones: readonly Renglon[], hoy: Fecha): Papel | null {
  const filas = enFilas(renglones);
  const todo = filas.map((f) => f.normal).join('\n');
  const rnc = rncDe(filas);
  const ncf = ncfDe(renglones.map((r) => r.texto));
  const dichos = dichosDe(filas);
  const articulos = articulosDe(filas, dichos);
  const t = buscarTotal(
    filas,
    dichos,
    suma(articulos.map((a) => BigInt(a.monto.replace('.', '')))),
  );
  if (
    !rnc &&
    !ncf &&
    !dichos.some((d) => d.que !== 'pagado') &&
    !/\brecibo\b|factura|cotizacion|proforma|comprobante de pago/.test(todo)
  )
    return null;
  const { fecha, vence, ultima } = fechasDe(filas, hoy);
  const visto = t ? claridad(filas, t.c) : 0;
  const rotulado = dichos.some((d) => d.que === 'total' && d.rango > 1 && d.c === t?.c);
  const clase = claseDe(todo, ncf, vence);
  const mayor = (que: Etiqueta) => {
    const c = dichos.filter((d) => d.que === que).reduce((m, d) => (d.c > m ? d.c : m), 0n);
    return c > 0n && t && c < t.c ? deCentavos(c) : null;
  };
  /** Con dos tasas el ITBIS es la suma, si el papel no la trae ya hecha. */
  const itbisDe = () => {
    const suyos = dichos.filter((d) => d.que === 'itbis' && d.rango > 1 && d.c > 0n);
    const hecha = suyos.find((d) => d.rango > 2);
    const tasas = suma([...new Set(suyos.map((d) => d.c))]);
    if (!t || hecha || suyos.length < 2 || tasas * 4n > t.c) return hecha ? hecha.c : null;
    return tasas;
  };
  const itbis = itbisDe();
  const monedas = filas.flatMap((f) => f.cifras.flatMap((c) => (c.moneda ? [c.moneda] : [])));
  const moneda = (['DOP', 'USD', 'EUR'] as const).find((m) => monedas.includes(m));
  return {
    clase,
    comercio: comercioDe(filas),
    concepto: conceptoDe(filas),
    rnc,
    ncf,
    // Un volante dice desde cuándo hasta cuándo se trabajó: se cobra al final.
    fecha: clase === 'nomina' ? ultima : fecha,
    vence,
    total: t ? deCentavos(t.c) : null,
    itbis: itbis && t && itbis < t.c ? deCentavos(itbis) : mayor('itbis'),
    propina: mayor('propina'),
    // En un recibo o un volante los renglones no son cosas compradas.
    articulos: clase === 'recibo' || clase === 'nomina' ? [] : articulos,
    giro: GIROS.find(([, re]) => re.test(todo))?.[0] ?? null,
    moneda:
      moneda ?? (/\busd\b|dolares/.test(todo) ? 'USD' : /\beuros?\b/.test(todo) ? 'EUR' : 'DOP'),
    pago: pagoDe(filas),
    seguro: !!t && (t.cuadra ? visto >= 80 : rotulado && visto >= 95),
  };
}

// ------------------------------------------------------------------ listas

export type Apunte = {
  texto: string;
  monto: TextoMonto;
  moneda: Papel['moneda'] | null;
  tipo: 'gasto' | 'ingreso' | 'me_deben' | 'le_debo';
  fecha: Fecha | null;
  /** Esa cifra no se leyó clara: se pide compararla. */
  dudoso: boolean;
};
export type Lista = {
  apuntes: Apunte[];
  /** La suma da el total escrito; null si no lo trae. */
  cuadra: boolean | null;
  /** Son deudas o pagos por hacer: puede que no haya salido nada todavía. */
  porPagar: boolean;
};

const RE_ENTRA = /ingres|entrad|cobr|\bhaber\b|recibid|ventas?\b/;
const RE_SALE = /gast|egres|salid|pagos?\b|\bdebe\b|compras?\b|por pagar|deudas?\b/;
const RE_ME_DEBEN = /me deben?\b/;
const RE_LE_DEBO = /\b(?:le |les )?debo\b/;
const RE_POR_PAGAR = /por pagar|deudas?\b|pendientes?\b|falta(?:n)? por/;
const RE_ES_INGRESO =
  /\bsueldo|salario|quincena|nomina|\bventas?\b|comision(?:es)? (?:de|por) venta|remesa|deposito|regalia|\bcobr|me pag[oa]|alquiler cobrado|ingreso/;
const RE_SUMA =
  /^(?:sub ?)?total|\btotal\b|\bsuma\b|balance|saldo|\bresta|me queda|sobra|diferencia/;
const RE_ES_FACTURA = new RegExp(
  `\\brnc\\b|\\bncf\\b|${ITBIS}|sub ?-? ?total|factura|comprobante|consumidor final|cotizacion|recib[io] de|\\bcaja (?:no|#|:|\\d)|cajer|\\bafp\\b|volante de|neto a`,
);

const RE_NEGOCIO =
  /colmado|supermercado|farmacia|ferreteria|restaurante|estacion|parqueo|tienda|taller|gracias|8[024]9[-. ]?\d{3}[-. ]?\d{4}/;

const PARECIDAS = ['17', '06', '38', '49', '56', '08'];
/** Si con una sola cifra parecida (1 por 7, 3 por 8) la lista suma su total, esa se leyó mal. */
function corregirUna(apuntes: Apunte[], total: bigint): boolean {
  const falta = total - apuntes.reduce((s, a) => s + BigInt(a.monto.replace('.', '')), 0n);
  const arreglos: [Apunte, string][] = [];
  for (const a of apuntes) {
    const n = a.monto.replace('.', '');
    for (let i = 0; i < n.length; i++)
      for (const [x, y] of PARECIDAS.flatMap((p) => [
        [p[0]!, p[1]!],
        [p[1]!, p[0]!],
      ])) {
        if (n[i] !== x) continue;
        const m = n.slice(0, i) + y + n.slice(i + 1);
        if (BigInt(m) - BigInt(n) === falta) arreglos.push([a, m]);
      }
  }
  // Si pudo ser en dos sitios, es el que no se leía claro.
  const unico = arreglos.length > 1 ? arreglos.filter(([a]) => a.dudoso) : arreglos;
  if (unico.length !== 1) return false;
  unico[0]![0].monto = deCentavos(BigInt(unico[0]![1]));
  return true;
}

/** "Luz 2,500 / Agua 600 / Total 3,100": apuntes sueltos, escritos a mano o en una hoja. */
export function leerLista(renglones: readonly Renglon[], hoy: Fecha): Lista | null {
  const filas = enFilas(renglones);
  const todo = filas.map((f) => f.normal).join('\n');
  if (RE_ES_FACTURA.test(todo)) return null;
  // El membrete de un negocio: lo demás es lo que se compró ahí.
  if (filas.some((f) => f.cifras.length === 0 && RE_NEGOCIO.test(f.normal))) return null;
  let tipo: Apunte['tipo'] | null = null;
  let columnas: { x: number; tipo: Apunte['tipo'] | null }[] = [];
  let dia: Fecha | null = null;
  const apuntes: Apunte[] = [];
  const sumas: bigint[] = [];
  let conLetras = 0;
  let porPagar = false;
  for (const f of filas) {
    if (/\p{L}{3}/u.test(f.texto)) conLetras++;
    const f0 = fechaAlInicio(f.texto);
    const suFecha = f0 && completarFecha(f0.fecha, hoy);
    const palabras = (f0 ? f0.resto : f.texto).split(' ').filter(Boolean);
    const cifras = f0 ? cifrasDe(palabras) : f.cifras;
    const ultima = cifras.at(-1);
    if (!ultima) {
      if (suFecha && palabras.length === 0) dia = suFecha;
      if (RE_POR_PAGAR.test(f.normal)) porPagar = true;
      const entra = RE_ENTRA.test(f.normal);
      const sale = RE_SALE.test(f.normal);
      if (entra && sale)
        // Los títulos de una tabla: cada monto es de la columna que tiene encima.
        columnas = f.trozos.flatMap((t) => {
          const n = normal(t.texto);
          const de = RE_ENTRA.test(n)
            ? ('ingreso' as const)
            : RE_SALE.test(n)
              ? ('gasto' as const)
              : null;
          return de || /balance|saldo|total/.test(n) ? [{ x: t.x + t.ancho / 2, tipo: de }] : [];
        });
      else if (RE_ME_DEBEN.test(f.normal)) tipo = 'me_deben';
      else if (RE_LE_DEBO.test(f.normal)) tipo = 'le_debo';
      else if (entra || sale) tipo = entra ? 'ingreso' : 'gasto';
      continue;
    }
    // La viñeta, el número de orden o los puntos hasta el monto no son parte del nombre.
    const nombre = limpiarNombre(
      palabras
        .slice(0, cifras[0]!.desde)
        .join(' ')
        .replace(/^\d{1,2}[.)-]\s*/, '')
        .replace(/[.…_=:-]{2,}|\s[=:-]\s?$/g, ' '),
    );
    const n = normal(nombre || f.texto);
    if (RE_SUMA.test(n)) {
      sumas.push(ultima.c);
      continue;
    }
    if (nombre.replace(/[^\p{L}]/gu, '').length < 2) continue;
    let suya = ultima;
    let suTipo = tipo;
    if (columnas.length > 1) {
      const lugar = (c: Cifra) => {
        const t = f.trozos.find((x) => x.texto.includes(palabras[c.hasta]!)) ?? f.trozos.at(-1)!;
        const x = t.x + t.ancho / 2;
        return columnas.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
      };
      const c = cifras.find((y) => lugar(y).tipo !== null);
      if (!c) continue;
      suya = c;
      suTipo = lugar(c).tipo;
    }
    apuntes.push({
      texto: nombre,
      monto: deCentavos(suya.c),
      moneda: suya.moneda,
      tipo:
        suya.signo !== 0
          ? suya.signo > 0
            ? 'ingreso'
            : 'gasto'
          : (suTipo ?? (RE_ES_INGRESO.test(n) ? 'ingreso' : 'gasto')),
      fecha: suFecha && suFecha <= hoy ? suFecha : dia && dia <= hoy ? dia : null,
      dudoso: claridad([f], suya.c) < CLARA,
    });
  }
  // Si la mayoría de los renglones no son apuntes, es otra cosa: un menú, una carta.
  if (apuntes.length < 2 || apuntes.length + sumas.length < conLetras * 0.5) return null;
  const de = (t: Apunte['tipo']) =>
    suma(apuntes.filter((a) => a.tipo === t).map((a) => BigInt(a.monto.replace('.', ''))));
  const posibles = [
    de('gasto'),
    de('ingreso'),
    de('gasto') + de('ingreso') + de('me_deben') + de('le_debo'),
    de('ingreso') - de('gasto'),
  ];
  const bien = (s: bigint) => posibles.some((p) => p > 0n && casi(p, s));
  const unTipo = apuntes.every((a) => a.tipo === apuntes[0]!.tipo);
  const cuadra =
    sumas.length === 0
      ? null
      : sumas.every(bien) || (sumas.length === 1 && unTipo && corregirUna(apuntes, sumas[0]!));
  // Si la suma da el total escrito, todas se leyeron bien.
  if (cuadra) for (const a of apuntes) a.dudoso = false;
  return { apuntes, cuadra, porPagar };
}
