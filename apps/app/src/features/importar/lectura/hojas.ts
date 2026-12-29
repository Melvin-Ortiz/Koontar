// CSV, Excel, HTML disfrazado de Excel y OFX: todo a filas de celdas de texto. Sin
// dependencias pesadas: un .xlsx es un zip con XML y solo hacen falta los valores.
import { deCentavos, fechas, type Fecha } from '@koontar/core';
import { strFromU8, unzipSync } from 'fflate';

import { detectarSeparador, partirCsv } from '../../movimientos/csv';
import { FalloLectura, type Estado, type LineaEstado, type MonedaEstado } from './tipos';
import { leerMontoCelda, redondear } from './valores';
import { hojasDeExcelViejo } from './xls';

/** Un archivo real de banco no pasa de esto; más es un error o un zip malicioso. */
const MAX_DESCOMPRIMIDO = 60 * 1024 * 1024;

// ------------------------------------------------------------------ texto

/** Los bancos mandan UTF-8, Windows-1252 y hasta UTF-16 sin marca (Banreservas, Santa Cruz). */
export function decodificar(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  const muestra = bytes.subarray(0, 2000);
  let par = 0;
  let impar = 0;
  muestra.forEach((x, i) => {
    if (x === 0) {
      if (i % 2) impar++;
      else par++;
    }
  });
  if (impar > muestra.length * 0.2) return new TextDecoder('utf-16le').decode(bytes);
  if (par > muestra.length * 0.2) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** ¿Es texto o un archivo binario con otro nombre? */
export function pareceTexto(texto: string): boolean {
  if (texto.trim() === '') return false;
  const muestra = texto.slice(0, 4000);
  const raros = (muestra.match(/[\u0000-\u0008\u000e-\u001f\ufffd]/g) ?? []).length;
  return raros < muestra.length * 0.02;
}

export function filasDeCsv(texto: string): string[][] {
  return partirCsv(texto, detectarSeparador(texto));
}

// ------------------------------------------------------------------ html

const ENTIDADES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  ntilde: 'ñ',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  Ntilde: 'Ñ',
};

function sinEntidades(s: string): string {
  return s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (todo, e: string) => {
    if (e[0] !== '#') return ENTIDADES[e] ?? todo;
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  });
}

/** Las filas de todas las tablas de una página. Los .xls de varios bancos son esto. */
export function filasDeHtml(html: string): string[][] {
  const limpio = html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  const filas: string[][] = [];
  for (const tr of limpio.split(/<tr\b[^>]*>/i).slice(1)) {
    const cuerpo = tr.split(/<\/tr>|<\/table>/i)[0]!;
    const fila: string[] = [];
    for (const g of cuerpo.matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)(?=<\/t[dh]>|<t[dh]\b|$)/gi)) {
      fila.push(
        sinEntidades(g[2]!.replace(/<[^>]+>/g, ' '))
          .replace(/\s+/g, ' ')
          .trim(),
      );
      const ancho = Math.min(20, Number(/colspan\s*=\s*["']?(\d+)/i.exec(g[1]!)?.[1] ?? 1));
      for (let i = 1; i < ancho; i++) fila.push('');
    }
    if (fila.length > 0) filas.push(fila);
  }
  return filas;
}

// ------------------------------------------------------------------ excel

const NUMEROS_DE_FECHA = new Set([
  14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 34, 35, 36, 50, 51, 52, 53, 54, 55, 56, 57, 58,
]);

function atributo(etiqueta: string, nombre: string): string | null {
  return new RegExp(`(?:^|\\s)${nombre}="([^"]*)"`).exec(etiqueta)?.[1] ?? null;
}

/** Qué estilos de celda muestran una fecha. */
function estilosDeFecha(xml: string): boolean[] {
  const propios = new Map<number, string>();
  for (const g of xml.matchAll(/<(?:\w+:)?numFmt\s([^>]*)>/g)) {
    propios.set(
      Number(atributo(g[1]!, 'numFmtId')),
      sinEntidades(atributo(g[1]!, 'formatCode') ?? ''),
    );
  }
  const bloque = /<(?:\w+:)?cellXfs\b[^>]*>([\s\S]*?)<\/(?:\w+:)?cellXfs>/.exec(xml)?.[1] ?? '';
  return [...bloque.matchAll(/<(?:\w+:)?xf\s([^>]*)>/g)].map((g) => {
    const id = Number(atributo(g[1]!, 'numFmtId') ?? 0);
    return esFormatoDeFecha(id, propios.get(id));
  });
}

function esFormatoDeFecha(id: number, codigo = ''): boolean {
  if (NUMEROS_DE_FECHA.has(id)) return true;
  const limpio = codigo.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
  return /[dy]/i.test(limpio) && !/[#0]/.test(limpio);
}

/** Un número de una celda, como fecha si su formato lo dice. */
function numeroDeCelda(v: string, esFecha: boolean, desde1904: boolean): string {
  const dias = Number(v);
  if (esFecha && dias > 20000 && dias < 80000) {
    return fechas.sumarDias(desde1904 ? '1904-01-01' : '1899-12-30', Math.floor(dias));
  }
  return numeroDeExcel(v);
}

/** Las hojas de un .xls de 97 a 2003. */
export function hojasDeXls(bytes: Uint8Array): string[][][] {
  try {
    return hojasDeExcelViejo(bytes, esFormatoDeFecha, (n, esFecha, desde1904) =>
      numeroDeCelda(String(n), esFecha, desde1904),
    );
  } catch (e) {
    // Leer fuera del archivo es un archivo cortado o dañado.
    throw e instanceof FalloLectura ? e : new FalloLectura('danado');
  }
}

/** Número de Excel como texto: sin notación científica ni colas de punto flotante. */
function numeroDeExcel(v: string): string {
  let s = v.trim();
  const g = /^(-?)(\d+)(?:\.(\d+))?E([+-]?\d+)$/i.exec(s);
  if (g) {
    const exp = Number(g[4]);
    const digitos = g[2]! + (g[3] ?? '');
    const punto = g[2]!.length + exp;
    if (Math.abs(exp) > 20) return s;
    s =
      punto <= 0
        ? `${g[1]}0.${'0'.repeat(-punto)}${digitos}`
        : punto >= digitos.length
          ? `${g[1]}${digitos.padEnd(punto, '0')}`
          : `${g[1]}${digitos.slice(0, punto)}.${digitos.slice(punto)}`;
  }
  if (!s.includes('.')) return s;
  const negativo = s.startsWith('-');
  const r = redondear(s.replace(/^-/, ''));
  return r === null ? s : `${negativo ? '-' : ''}${r}`;
}

function columnaDe(ref: string | null, siguiente: number): number {
  const letras = ref ? /^[A-Z]+/.exec(ref)?.[0] : null;
  if (!letras) return siguiente;
  return [...letras].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;
}

/** Las hojas de un .xlsx, cada una como filas de texto. */
export function hojasDeExcel(bytes: Uint8Array): string[][][] {
  let total = 0;
  let archivos: Record<string, Uint8Array>;
  try {
    archivos = unzipSync(bytes, {
      filter: (a) => {
        if (
          !/^xl\/(?:workbook\.xml|styles\.xml|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/i.test(
            a.name,
          )
        ) {
          return false;
        }
        total += a.originalSize;
        if (total > MAX_DESCOMPRIMIDO) throw new FalloLectura('muy_grande');
        return true;
      },
    });
  } catch (e) {
    if (e instanceof FalloLectura) throw e;
    throw new FalloLectura('danado');
  }
  const leer = (n: string) => {
    const k = Object.keys(archivos).find((x) => x.toLowerCase() === n.toLowerCase());
    return k ? strFromU8(archivos[k]!) : '';
  };
  const libro = leer('xl/workbook.xml');
  if (!libro) throw new FalloLectura('formato_desconocido');
  const desde1904 = /date1904="(?:1|true)"/.test(libro);
  const deFecha = estilosDeFecha(leer('xl/styles.xml'));
  const textos = [
    ...leer('xl/sharedStrings.xml').matchAll(/<(?:\w+:)?si\b[^>]*>([\s\S]*?)<\/(?:\w+:)?si>/g),
  ].map((g) => textoDe(g[1]!));

  return Object.keys(archivos)
    .filter((n) => /^xl\/worksheets\//i.test(n))
    .sort((a, b) => Number(/\d+/.exec(a)?.[0] ?? 0) - Number(/\d+/.exec(b)?.[0] ?? 0))
    .map((n) => {
      const xml = strFromU8(archivos[n]!);
      const filas: string[][] = [];
      for (const f of xml.matchAll(/<(?:\w+:)?row\b[^>]*>([\s\S]*?)<\/(?:\w+:)?row>/g)) {
        const fila: string[] = [];
        for (const c of f[1]!.matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
          const attrs = c[1]!;
          const cuerpo = c[2] ?? '';
          const col = columnaDe(atributo(attrs, 'r'), fila.length);
          if (col > 200) continue;
          while (fila.length < col) fila.push('');
          fila[col] = valorDeCelda(attrs, cuerpo, textos, deFecha, desde1904);
        }
        if (fila.some((x) => x !== '')) filas.push(fila);
      }
      return filas;
    });
}

function textoDe(xml: string): string {
  // Los <rPh> son guías fonéticas, no el texto.
  return sinEntidades(
    [
      ...xml
        .replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '')
        .matchAll(/<(?:\w+:)?t\b[^>]*>([\s\S]*?)<\/(?:\w+:)?t>/g),
    ]
      .map((g) => g[1]!)
      .join(''),
  ).trim();
}

function valorDeCelda(
  attrs: string,
  cuerpo: string,
  textos: readonly string[],
  deFecha: readonly boolean[],
  desde1904: boolean,
): string {
  const tipo = atributo(attrs, 't');
  if (tipo === 'inlineStr') return textoDe(cuerpo);
  const v = sinEntidades(/<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/.exec(cuerpo)?.[1] ?? '');
  if (v === '') return '';
  if (tipo === 's') return textos[Number(v)] ?? '';
  if (tipo === 'str') return v.trim();
  if (tipo === 'd') return v.slice(0, 10);
  if (tipo === 'e' || tipo === 'b') return '';
  return numeroDeCelda(v, deFecha[Number(atributo(attrs, 's') ?? 0)] ?? false, desde1904);
}

// ------------------------------------------------------------------ ofx

/** OFX y QFX: el formato de los programas de contabilidad. Trae todo dicho, sin adivinar. */
export function estadosDeOfx(texto: string): Estado[] {
  const campo = (bloque: string, n: string) =>
    sinEntidades(new RegExp(`<${n}>([^<\\r\\n]*)`, 'i').exec(bloque)?.[1] ?? '').trim() || null;
  const fecha = (s: string | null): Fecha | null => {
    const g = /^(\d{4})(\d{2})(\d{2})/.exec(s ?? '');
    if (!g) return null;
    const f = `${g[1]}-${g[2]}-${g[3]}`;
    return fechas.esFecha(f) ? f : null;
  };
  const monto = (s: string | null) => {
    const m = s === null ? null : leerMontoCelda(s);
    return m ? (m.signo < 0 ? -m.centavos : m.centavos) : null;
  };
  return texto
    .split(/<(?=(?:CC)?STMTRS>)/i)
    .slice(1)
    .map((b): Estado => {
      const tarjeta = /^CCSTMTRS>/i.test(b);
      const omitidas: Estado['omitidas'] = [];
      const lineas = b
        .split(/<STMTTRN>/i)
        .slice(1)
        .map((x) => x.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0]!)
        .flatMap((x) => {
          const f = fecha(campo(x, 'DTUSER') ?? campo(x, 'DTPOSTED'));
          const m = monto(campo(x, 'TRNAMT'));
          const nombre = campo(x, 'NAME') ?? '';
          const nota = campo(x, 'MEMO') ?? '';
          const descripcion = nombre.includes(nota) ? nombre : `${nombre} ${nota}`.trim();
          if (!f || m === null || m === 0n) {
            omitidas.push({ texto: descripcion, motivo: 'No trae fecha o monto' });
            return [];
          }
          return [{ f, m, descripcion, ref: campo(x, 'FITID') }];
        })
        .sort((x, y) => (x.f < y.f ? -1 : x.f > y.f ? 1 : 0))
        .map((x, i): LineaEstado => ({
          numero: i + 1,
          fecha: x.f,
          posteo: null,
          descripcion: x.descripcion.slice(0, 200),
          referencia: x.ref,
          monto: deCentavos(x.m),
          saldo: null,
          signoDudoso: false,
          noCuadra: false,
        }));
      const saldo = monto(campo(/<LEDGERBAL>[\s\S]*/i.exec(b)?.[0] ?? '', 'BALAMT'));
      const cuenta = (campo(b, 'ACCTID') ?? '').replace(/\D/g, '');
      const moneda = campo(b, 'CURDEF')?.toUpperCase();
      return {
        banco: null,
        producto: tarjeta ? 'tarjeta' : 'cuenta',
        ultimos4: cuenta.length >= 4 ? cuenta.slice(-4) : null,
        moneda:
          moneda === 'DOP' || moneda === 'USD' || moneda === 'EUR'
            ? (moneda as MonedaEstado)
            : null,
        desde: fecha(campo(b, 'DTSTART')) ?? lineas[0]?.fecha ?? null,
        hasta: fecha(campo(b, 'DTEND')) ?? lineas.at(-1)?.fecha ?? null,
        saldoInicial: null,
        saldoFinal: saldo === null ? null : deCentavos(saldo),
        tarjeta: tarjeta ? { limite: null, pagoMinimo: null, fechaLimite: null } : null,
        lineas,
        omitidas,
        comprobacion: { cuadra: null, diferencia: null },
        deImagen: false,
      };
    })
    .filter((e) => e.lineas.length > 0);
}
