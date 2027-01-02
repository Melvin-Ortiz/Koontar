// De una factura a un gasto. Primero el código QR de la factura electrónica (trae el monto y
// el NCF exactos); si no hay, el texto que se reconoce en la foto. Lógica pura.
import { comparar, deCentavos, type Fecha, type TextoMonto } from '@koontar/core';

import type { Trozo } from '../importar/lectura/tipos';
import { completarFecha, fechaAlInicio, normal } from '../importar/lectura/valores';

import { leerPapel, renglonesCon, renglonesDeTexto, type Papel, type Renglon } from './papel';
import { leerDinero } from './texto';

/** Lo que la DGII tiene registrado de un comprobante electrónico. */
export type EnDgii = { estado: string; aceptada: boolean };
/** Lo que responde la función `dgii` (supabase/functions/dgii). */
export type Timbre = EnDgii & {
  comercio: string | null;
  rnc: string | null;
  ncf: string | null;
  fecha: Fecha | null;
  itbis: TextoMonto | null;
  total: TextoMonto | null;
};

export type Factura = Papel & {
  deQr: boolean;
  /** La dirección del código QR, para consultarla en la DGII. */
  qr: string | null;
  dgii: EnDgii | null;
};

const VACIA: Omit<Papel, 'total'> = {
  clase: 'factura',
  comercio: null,
  concepto: null,
  rnc: null,
  ncf: null,
  fecha: null,
  vence: null,
  itbis: null,
  propina: null,
  articulos: [],
  giro: null,
  moneda: 'DOP',
  pago: null,
  seguro: true,
};

const RE_NCF = /^(E\d{12}|B\d{10})$/;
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
    ...VACIA,
    clase: ncf.startsWith('E34') ? 'devolucion' : 'factura',
    rnc: rnc.length === 9 || rnc.length === 11 ? rnc : null,
    ncf,
    fecha: fecha && fecha <= hoy ? fecha : null,
    total: total.monto,
    deQr: true,
    qr: u.href,
    dgii: null,
  };
}

/** Los pedazos reconocidos en renglones de texto, de arriba abajo. */
export const renglonesDe = (trozos: readonly Trozo[]): string[] =>
  renglonesCon(trozos).map((r) => r.texto);

export function leerFacturaDe(renglones: readonly Renglon[], hoy: Fecha): Factura | null {
  const p = leerPapel(renglones, hoy);
  return p && { ...p, deQr: false, qr: null, dgii: null };
}
export const leerTextoFactura = (renglones: readonly string[], hoy: Fecha) =>
  leerFacturaDe(renglonesDeTexto(renglones), hoy);

/** Junta el QR (exacto) con lo que se leyó en la foto (el nombre, lo comprado, cómo se pagó). */
export function juntarFactura(qr: Factura | null, texto: Factura | null): Factura | null {
  if (!qr) return texto;
  if (!texto) return qr;
  const cabe = (m: string | null) => (m && comparar(m, qr.total ?? deCentavos(0n)) < 0 ? m : null);
  // Una factura en dólares dice su total en dólares, y el código siempre lo da en pesos.
  return {
    ...texto,
    clase: qr.clase === 'devolucion' ? qr.clase : texto.clase,
    rnc: qr.rnc ?? texto.rnc,
    ncf: qr.ncf,
    fecha: qr.fecha ?? texto.fecha,
    total: qr.total,
    itbis: texto.moneda === 'DOP' ? cabe(texto.itbis) : null,
    propina: texto.moneda === 'DOP' ? cabe(texto.propina) : null,
    moneda: qr.moneda,
    seguro: true,
    deQr: true,
    qr: qr.qr,
    dgii: qr.dgii,
  };
}

const pares = (t: string) => {
  const n = normal(t).replace(/[^a-z0-9]/g, '');
  return new Set(Array.from({ length: Math.max(0, n.length - 1) }, (_, i) => n.slice(i, i + 2)));
};
/** "FARMACIA SANTAEMLIA" y "FARMACIA SANTA EMILIA SRL" son el mismo; "La Sirena" y su empresa, no. */
function parecidos(a: string, b: string): boolean {
  const x = pares(a);
  const y = pares(b);
  const juntos = [...x].filter((p) => y.has(p)).length;
  return juntos >= Math.min(x.size, y.size) * 0.6 && juntos > 2;
}

/** Con lo que dice la DGII: todo exacto, y el nombre bien escrito. */
export function conDgii(f: Factura, t: Timbre | null): Factura {
  if (!t || t.ncf !== f.ncf) return f;
  return {
    ...f,
    // El letrero de la tienda dice más que el nombre de su empresa, si son distintos.
    comercio:
      t.comercio && (!f.comercio || parecidos(f.comercio, t.comercio)) ? t.comercio : f.comercio,
    rnc: t.rnc ?? f.rnc,
    fecha: t.fecha ?? f.fecha,
    itbis: t.itbis && comparar(t.itbis, '0') > 0 ? t.itbis : f.itbis,
    total: t.total ?? f.total,
    dgii: { estado: t.estado, aceptada: t.aceptada },
  };
}

/** ¿Lo reconocido parece una factura o un recibo, y no un estado de cuenta? */
export function pareceFactura(renglones: readonly string[]): boolean {
  const t = normal(renglones.join(' '));
  if (/estado de cuenta|balance (?:anterior|inicial)|saldo anterior|fecha de corte/.test(t))
    return /\bncf\b|comprobante fiscal/.test(t);
  return /\bncf\b|\bitbis\b|sub ?-?total|\btotal\b|factura|consumidor final|comprobante|recib[io]|cotizacion|proforma|presupuesto|neto a (?:pagar|recibir)/.test(
    t,
  );
}
