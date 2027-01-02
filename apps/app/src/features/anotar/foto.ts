// Una foto, una captura o un PDF → lo que hay que anotar: una factura, un recibo, una cotización,
// una lista de gastos o un aviso del banco. Se lee en el equipo de la persona: la foto no se envía
// ni se guarda. De una factura electrónica solo se consulta su código en la DGII.
import type { Fecha } from '@koontar/core';

import { entorno, leerQr, leerQrPagina } from '../importar/entorno';
import { tipoDeImagen, type Avance } from '../importar/lectura/leer';
import { trozosDePagina, type DocumentoPdf } from '../importar/lectura/pdf';
import type { Trozo } from '../importar/lectura/tipos';

import { preguntarDgii } from './dgii';
import { entenderPapel, type LecturaFoto } from './entender';
import { conDgii, juntarFactura, leerFacturaDe, leerQrFactura, type Timbre } from './factura';
import { renglonesCon } from './papel';

const esPdf = (b: Uint8Array) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44;
const esDeLaDgii = (hoy: Fecha) => (t: string) => leerQrFactura(t, hoy) !== null;
/** El papel dice que es electrónico: su código tiene que estar en alguna parte. */
const RE_ELECTRONICA = /\bE3\d{11}|e-?\s?ncf|electr[oó]nic|c[oó]digo de seguridad/i;

async function conCodigo(
  qr: string,
  trozos: readonly Trozo[],
  enDgii: Promise<Timbre | null>,
  hoy: Fecha,
): Promise<LecturaFoto> {
  const texto = trozos.length > 0 ? leerFacturaDe(renglonesCon(trozos), hoy) : null;
  const factura = juntarFactura(leerQrFactura(qr, hoy), texto)!;
  return { tipo: 'factura', factura: conDgii(factura, await enDgii) };
}

async function leerImagen(
  bytes: Uint8Array,
  tipo: string,
  hoy: Fecha,
  avance: (a: Avance) => void,
): Promise<LecturaFoto> {
  const sirve = esDeLaDgii(hoy);
  let qr = await leerQr(bytes, tipo, sirve);
  // Se pregunta mientras se leen las letras.
  const enDgii = qr ? preguntarDgii(qr) : null;
  avance({ paso: 'mirando', hecho: 0, total: 1 });
  let trozos: Trozo[] = [];
  try {
    trozos = await entorno.mirarImagen(bytes, tipo, (p) =>
      avance({ paso: 'mirando', hecho: p, total: 1 }),
    );
  } catch (e) {
    // Con el código ya se sabe cuánto fue: el nombre del comercio puede faltar.
    if (!qr) throw e;
  }
  if (!qr && RE_ELECTRONICA.test(trozos.map((t) => t.texto).join(' ')))
    qr = await leerQr(bytes, tipo, sirve, true).catch(() => null);
  return qr ? conCodigo(qr, trozos, enDgii ?? preguntarDgii(qr), hoy) : entenderPapel(trozos, hoy);
}

async function leerPdf(
  doc: DocumentoPdf,
  hoy: Fecha,
  avance: (a: Avance) => void,
): Promise<LecturaFoto> {
  // Una factura cabe en dos páginas; un estado de cuenta casi nunca.
  const paginas = Math.min(doc.numPages, 2);
  let trozos: Trozo[] = [];
  for (let i = 1; i <= paginas; i++)
    trozos.push(...(await trozosDePagina(await doc.getPage(i), i)));
  // Escaneado: la página es una foto.
  if (trozos.reduce((n, t) => n + t.texto.length, 0) < 40 && doc.numPages <= 4) {
    trozos = [];
    for (let i = 1; i <= paginas; i++)
      trozos.push(
        ...(await entorno.mirarPagina(doc, i, (p) =>
          avance({ paso: 'mirando', hecho: i - 1 + p, total: paginas }),
        )),
      );
  }
  if (RE_ELECTRONICA.test(trozos.map((t) => t.texto).join(' ')))
    for (let i = 1; i <= paginas; i++) {
      const qr = await leerQrPagina(doc, i, esDeLaDgii(hoy)).catch(() => null);
      if (qr) return conCodigo(qr, trozos, preguntarDgii(qr), hoy);
    }
  const r = entenderPapel(trozos, hoy);
  // En un PDF de varias páginas, unas cifras sueltas con un total son de otra cosa.
  return r.tipo !== 'factura' ||
    doc.numPages <= 2 ||
    r.factura.ncf ||
    r.factura.rnc ||
    r.factura.clase !== 'factura'
    ? r
    : { tipo: 'otro' };
}

export async function leerFoto(
  bytes: Uint8Array,
  hoy: Fecha,
  avance: (a: Avance) => void,
): Promise<LecturaFoto> {
  avance({ paso: 'abriendo', hecho: 0, total: 1 });
  const imagen = tipoDeImagen(bytes);
  if (imagen) return leerImagen(bytes, imagen, hoy, avance);
  if (!esPdf(bytes)) return { tipo: 'otro' };
  const doc = await entorno.abrirPdf(bytes, undefined);
  try {
    return await leerPdf(doc, hoy, avance);
  } finally {
    doc.cerrar();
  }
}
