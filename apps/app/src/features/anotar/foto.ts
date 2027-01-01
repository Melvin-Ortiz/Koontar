// Una foto o un PDF de una factura → sus datos. Se lee en el equipo de la persona: la foto no
// se envía ni se guarda.
import type { Fecha } from '@koontar/core';

import { entorno, leerQr } from '../importar/entorno';
import { tipoDeImagen, type Avance } from '../importar/lectura/leer';
import { trozosDePagina } from '../importar/lectura/pdf';
import type { Trozo } from '../importar/lectura/tipos';

import {
  juntarFactura,
  leerQrFactura,
  leerTextoFactura,
  pareceFactura,
  renglonesDe,
  type Factura,
} from './factura';

export type LecturaFoto =
  | { tipo: 'factura'; factura: Factura }
  /** No es una factura: un estado de cuenta, un Excel… lo lee Importar. */
  | { tipo: 'otro' };

/** Con una foto movida los números se confunden entre sí: un total borroso se pide comparar. */
function conDudas(f: Factura | null, trozos: readonly Trozo[]): Factura | null {
  if (!f?.total || !f.seguro) return f;
  const cifras = f.total.replace(/\D/g, '');
  const visto = Math.max(
    0,
    ...trozos.filter((x) => x.texto.replace(/\D/g, '') === cifras).map((x) => x.confianza ?? 100),
  );
  return visto >= 80 ? f : { ...f, seguro: false };
}

const esPdf = (b: Uint8Array) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44;

export async function leerFactura(
  bytes: Uint8Array,
  hoy: Fecha,
  avance: (a: Avance) => void,
): Promise<LecturaFoto> {
  avance({ paso: 'abriendo', hecho: 0, total: 1 });
  const imagen = tipoDeImagen(bytes);
  if (imagen) {
    const qr = (await leerQr(bytes, imagen))
      .map((x) => leerQrFactura(x, hoy))
      .find((x) => x !== null);
    avance({ paso: 'mirando', hecho: 0, total: 1 });
    let texto: Factura | null = null;
    let suTexto = false;
    try {
      const trozos = await entorno.mirarImagen(bytes, imagen, (p) =>
        avance({ paso: 'mirando', hecho: p, total: 1 }),
      );
      const renglones = renglonesDe(trozos);
      suTexto = pareceFactura(renglones);
      texto = conDudas(leerTextoFactura(renglones, hoy), trozos);
    } catch (e) {
      // Con el código ya se sabe cuánto fue: el nombre del comercio puede faltar.
      if (!qr) throw e;
    }
    const factura = juntarFactura(qr ?? null, suTexto || qr ? texto : null);
    return factura ? { tipo: 'factura', factura } : { tipo: 'otro' };
  }
  if (!esPdf(bytes)) return { tipo: 'otro' };
  const doc = await entorno.abrirPdf(bytes, undefined);
  try {
    // Una factura cabe en dos páginas; un estado de cuenta casi nunca.
    const trozos: Trozo[] = [];
    for (let i = 1; i <= Math.min(doc.numPages, 2); i++) {
      trozos.push(...(await trozosDePagina(await doc.getPage(i), i)));
    }
    const renglones = renglonesDe(trozos);
    const factura = pareceFactura(renglones) ? leerTextoFactura(renglones, hoy) : null;
    return factura?.total && (factura.ncf || factura.rnc)
      ? { tipo: 'factura', factura }
      : { tipo: 'otro' };
  } finally {
    doc.cerrar();
  }
}
