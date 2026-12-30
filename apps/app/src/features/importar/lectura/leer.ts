// Puerta de entrada: un archivo cualquiera → los estados que trae. Reconoce el formato por
// su contenido, no por el nombre (los bancos llaman ".xls" a una página web y ".pdf" a una
// página de error). Lo que depende del navegador entra por `Entorno`.
import type { Fecha } from '@koontar/core';

import { leerRenglones } from './documento';
import {
  decodificar,
  estadosDeOfx,
  filasDeCsv,
  filasDeHtml,
  hojasDeExcel,
  hojasDeXls,
  pareceTexto,
} from './hojas';
import { tieneCasillas, limpiarPegado, tablasPegadas, tieneColumnas } from './pegado';
import { trozosDePdf, type DocumentoPdf } from './pdf';
import { agruparRenglones, renglonesDeHoja, renglonesDeTexto } from './renglones';
import { FalloLectura, type Estado, type Trozo } from './tipos';

export type Avance = { paso: 'abriendo' | 'leyendo' | 'mirando'; hecho: number; total: number };

export type Entorno = {
  /** Lanza FalloLectura('pide_clave' | 'clave_incorrecta' | 'danado'). */
  abrirPdf(
    bytes: Uint8Array,
    clave: string | undefined,
  ): Promise<DocumentoPdf & { cerrar(): void }>;
  /** Reconoce el texto de una página de PDF escaneada. */
  mirarPagina(doc: DocumentoPdf, pagina: number, avance: (parte: number) => void): Promise<Trozo[]>;
  /** Reconoce el texto de una foto. */
  mirarImagen(bytes: Uint8Array, tipo: string, avance: (parte: number) => void): Promise<Trozo[]>;
};

export type Pedido = {
  bytes: Uint8Array;
  clave?: string;
  hoy: Fecha;
  avance?: (a: Avance) => void;
};

export const MAX_BYTES = 25 * 1024 * 1024;
const MAX_PAGINAS = 150;
const MAX_PAGINAS_IMAGEN = 15;

const empieza = (b: Uint8Array, ...firma: number[]) => firma.every((x, i) => b[i] === x);

export function tipoDeImagen(b: Uint8Array): string | null {
  if (empieza(b, 0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (empieza(b, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  const marca = String.fromCharCode(...b.subarray(0, 12));
  if (marca.startsWith('RIFF') && marca.endsWith('WEBP')) return 'image/webp';
  if (/ftyp(?:heic|heix|mif1|msf1|avif)/.test(marca)) return 'image/heic';
  return null;
}

function esPdf(b: Uint8Array): boolean {
  return String.fromCharCode(...b.subarray(0, 1024)).includes('%PDF-');
}

/** Los estados con movimientos; si no hay ninguno, lo dice con un motivo. */
function exigir(estados: Estado[]): Estado[] {
  const utiles = estados.filter((e) => e.lineas.length > 0);
  if (utiles.length === 0) throw new FalloLectura('sin_movimientos');
  return utiles;
}

export async function leerArchivo(p: Pedido, entorno: Entorno): Promise<Estado[]> {
  const { bytes, hoy } = p;
  if (bytes.length === 0) throw new FalloLectura('vacio');
  if (bytes.length > MAX_BYTES) throw new FalloLectura('muy_grande');
  p.avance?.({ paso: 'abriendo', hecho: 0, total: 1 });

  if (esPdf(bytes)) return leerPdf(p, entorno);

  const imagen = tipoDeImagen(bytes);
  if (imagen) {
    const trozos = await entorno.mirarImagen(bytes, imagen, (x) =>
      p.avance?.({ paso: 'mirando', hecho: x, total: 1 }),
    );
    if (trozos.length < 8) throw new FalloLectura('imagen_ilegible');
    return exigir(leerRenglones(agruparRenglones(trozos), { hoja: false, deImagen: true, hoy }));
  }

  if (empieza(bytes, 0x50, 0x4b)) {
    const hojas = hojasDeExcel(bytes);
    return exigir(hojas.flatMap((h) => leerRenglones(renglonesDeHoja(h), { hoja: true, hoy })));
  }
  if (empieza(bytes, 0xd0, 0xcf, 0x11, 0xe0)) {
    const hojas = hojasDeXls(bytes);
    return exigir(hojas.flatMap((h) => leerRenglones(renglonesDeHoja(h), { hoja: true, hoy })));
  }

  const texto = decodificar(bytes);
  if (texto.trim() === '') throw new FalloLectura('vacio');
  if (!pareceTexto(texto)) throw new FalloLectura('formato_desconocido');
  return leerTexto(texto, hoy);
}

/** Texto pegado, CSV, TXT, OFX o una página web con tabla. */
export function leerTexto(texto: string, hoy: Fecha): Estado[] {
  if (/<OFX>|^OFXHEADER/im.test(texto)) return exigir(estadosDeOfx(texto));
  if (/^\s*<(?:!doctype html|html|table|head|meta|div)\b/i.test(texto)) {
    const filas = filasDeHtml(texto);
    if (filas.length < 2) throw new FalloLectura('pagina_web');
    return exigir(leerRenglones(renglonesDeHoja(filas), { hoja: true, hoy }));
  }
  const limpio = limpiarPegado(texto);
  const deHoja = (filas: string[][]) => leerRenglones(renglonesDeHoja(filas), { hoja: true, hoy });
  // Copiado de un PDF, "1,234.50 8,765.50" no son tres casillas: esa coma es del monto.
  const candidatos = [
    tieneCasillas(limpio) ? deHoja(filasDeCsv(limpio)) : [],
    tieneColumnas(limpio) ? leerRenglones(renglonesDeTexto(limpio), { hoja: false, hoy }) : [],
    ...tablasPegadas(limpio, hoy).map(deHoja),
  ];
  // Que cuadre con los balances pesa más que traer más renglones.
  const valor = (e: Estado[]) =>
    e.reduce((s, x) => s + x.lineas.length * (x.comprobacion.cuadra === true ? 5 : 1), 0);
  return exigir(candidatos.reduce((a, b) => (valor(b) > valor(a) ? b : a)));
}

/** ¿El texto de la página se puede leer, o es una fuente con letras cambiadas? */
function legible(trozos: readonly Trozo[]): boolean {
  const t = trozos.map((x) => x.texto).join(' ');
  if (t.length < 40) return false;
  return (t.match(/[\p{Script=Latin}\d .,:/$()-]/gu) ?? []).length > t.length * 0.8;
}

async function leerPdf(p: Pedido, entorno: Entorno): Promise<Estado[]> {
  const doc = await entorno.abrirPdf(p.bytes, p.clave);
  try {
    if (doc.numPages > MAX_PAGINAS) throw new FalloLectura('muy_grande');
    const { trozos } = await trozosDePdf(doc, (hecho, total) =>
      p.avance?.({ paso: 'leyendo', hecho, total }),
    );
    const estados = leerRenglones(agruparRenglones(trozos), { hoja: false, hoy: p.hoy });
    if (estados.some((e) => e.lineas.length > 0)) return exigir(estados);

    // Sin movimientos en el texto: si las páginas son imágenes, se reconocen las letras.
    const porMirar: number[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      if (!legible(trozos.filter((t) => t.pagina === n))) porMirar.push(n);
    }
    if (porMirar.length === 0) throw new FalloLectura('sin_movimientos');
    const lista = porMirar.slice(0, MAX_PAGINAS_IMAGEN);
    const vistos: Trozo[] = [];
    for (const [i, n] of lista.entries()) {
      p.avance?.({ paso: 'mirando', hecho: i, total: lista.length });
      vistos.push(
        ...(await entorno.mirarPagina(doc, n, (x) =>
          p.avance?.({ paso: 'mirando', hecho: i + x, total: lista.length }),
        )),
      );
    }
    if (vistos.length < 8) throw new FalloLectura('imagen_ilegible');
    return exigir(
      leerRenglones(agruparRenglones(vistos), { hoja: false, deImagen: true, hoy: p.hoy }),
    );
  } finally {
    doc.cerrar();
  }
}
