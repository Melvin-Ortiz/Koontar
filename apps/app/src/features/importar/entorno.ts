// Lo que el lector necesita del navegador: abrir PDF con pdf.js y reconocer letras con
// tesseract.js. Las dos piezas las sirve la propia app desde /lector (scripts/lector.mjs) y
// solo se descargan al usarlas. El archivo y su clave nunca salen del equipo.
import { emparejarLuz, grisesDe, inclinacion } from './lectura/foto';
import { trozosDePalabras, type PalabraVista } from './lectura/imagen';
import type { Entorno } from './lectura/leer';
import type { DocumentoPdf } from './lectura/pdf';
import { FalloLectura, type Trozo } from './lectura/tipos';

/** Leer PDF y fotos solo existe en la web por ahora. */
export const LEE_PDF = true;

type Pdfjs = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(o: Record<string, unknown>): {
    promise: Promise<DocumentoPdf>;
    destroy(): Promise<void>;
  };
};
type PaginaDibujable = {
  getViewport(o: { scale: number }): { width: number; height: number };
  render(o: Record<string, unknown>): { promise: Promise<void> };
};
type Tesseract = {
  createWorker(
    idioma: string,
    modo: number,
    o: Record<string, unknown>,
  ): Promise<{
    setParameters(p: Record<string, string>): Promise<unknown>;
    recognize(
      i: HTMLCanvasElement,
      o: object,
      salida: object,
    ): Promise<{ data: { blocks: Bloque[] | null } }>;
    terminate(): Promise<unknown>;
  }>;
};
type Caja = { x0: number; y0: number; x1: number; y1: number };
type Bloque = {
  paragraphs: {
    lines: { baseline: Caja; words: { text: string; confidence: number; bbox: Caja }[] }[];
  }[];
};

type Punto = { data: string } | null;
type DetectorQr = new (o: { formats: string[] }) => {
  detect(i: HTMLCanvasElement): Promise<{ rawValue: string }[]>;
};

declare global {
  var koontarPdfjs: Pdfjs | undefined;
  var Tesseract: Tesseract | undefined;
  var jsQR: ((d: Uint8ClampedArray, ancho: number, alto: number, o?: object) => Punto) | undefined;
  var BarcodeDetector: DetectorQr | undefined;
}

const base = () => `${window.location.origin}/lector`;

function cargarGuion(src: string, modulo: boolean): Promise<void> {
  return new Promise((ok, mal) => {
    const s = document.createElement('script');
    s.src = src;
    if (modulo) s.type = 'module';
    s.onload = () => ok();
    s.onerror = () => {
      s.remove();
      mal(new FalloLectura('lector_no_cargo'));
    };
    document.head.append(s);
  });
}

async function pdfjs(): Promise<Pdfjs> {
  if (!globalThis.koontarPdfjs) await cargarGuion(`${base()}/cargar-pdf.mjs`, true);
  const p = globalThis.koontarPdfjs;
  if (!p) throw new FalloLectura('lector_no_cargo');
  p.GlobalWorkerOptions.workerSrc = `${base()}/pdf.worker.min.mjs`;
  return p;
}

async function abrirPdf(bytes: Uint8Array, clave: string | undefined) {
  const p = await pdfjs();
  const tarea = p.getDocument({
    // pdf.js se queda con los bytes que recibe: va una copia para poder reintentar con clave.
    data: bytes.slice(),
    password: clave,
    verbosity: 0,
    standardFontDataUrl: `${base()}/fuentes/`,
    cMapUrl: `${base()}/cmaps/`,
    cMapPacked: true,
    wasmUrl: `${base()}/wasm/`,
    enableXfa: false,
  });
  try {
    const doc = await tarea.promise;
    return Object.assign(doc, { cerrar: () => void tarea.destroy() });
  } catch (e) {
    void tarea.destroy();
    const nombre = e instanceof Error ? e.name : '';
    if (nombre === 'PasswordException') {
      throw new FalloLectura(clave === undefined ? 'pide_clave' : 'clave_incorrecta');
    }
    // Sin red a mitad de la descarga del lector no es culpa del archivo.
    if (/worker|fetch|network/i.test(String(e))) throw new FalloLectura('lector_no_cargo');
    throw new FalloLectura('danado');
  }
}

/** Ancho con el que se reconocen bien las letras de un estado sin gastar la memoria del teléfono. */
const ANCHO_OCR = 2000;
const ALTO_OCR = 6000;

function lienzo(ancho: number, alto: number) {
  const c = document.createElement('canvas');
  c.width = Math.round(ancho);
  c.height = Math.round(alto);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new FalloLectura('imagen_ilegible');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, c.width, c.height);
  return { c, ctx };
}

async function reconocer(
  c: HTMLCanvasElement,
  pagina: number,
  avance: (parte: number) => void,
): Promise<Trozo[]> {
  if (!globalThis.Tesseract) await cargarGuion(`${base()}/tesseract.min.js`, false);
  const t = globalThis.Tesseract;
  if (!t) throw new FalloLectura('lector_no_cargo');
  let obrero;
  try {
    obrero = await t.createWorker('spa', 1, {
      workerPath: `${base()}/tesseract.worker.min.js`,
      corePath: `${base()}/nucleo`,
      langPath: `${base()}/idioma`,
      gzip: true,
      workerBlobURL: false,
      logger: (m: { status: string; progress: number }) => {
        if (m.status === 'recognizing text') avance(m.progress);
      },
    });
  } catch {
    throw new FalloLectura('lector_no_cargo');
  }
  try {
    // Modo 6: un solo bloque de texto. Así cada renglón de la tabla queda en un renglón.
    await obrero.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
    const { data } = await obrero.recognize(c, {}, { blocks: true });
    const palabras: PalabraVista[] = (data.blocks ?? []).flatMap((b) =>
      b.paragraphs.flatMap((p) =>
        p.lines.flatMap((l) => {
          // La altura se toma de la línea base en el centro de la página: endereza la foto.
          const { x0, y0, x1, y1 } = l.baseline;
          const pendiente = x1 > x0 ? (y1 - y0) / (x1 - x0) : 0;
          const y = y0 + pendiente * (c.width / 2 - x0);
          return l.words.map((w) => ({
            texto: w.text,
            confianza: w.confidence,
            x0: w.bbox.x0,
            x1: w.bbox.x1,
            y0: y - (w.bbox.y1 - w.bbox.y0),
            y1: y,
          }));
        }),
      ),
    );
    return trozosDePalabras(palabras, pagina, 595 / c.width);
  } finally {
    await obrero.terminate();
  }
}

async function abrirImagen(bytes: Uint8Array, tipo: string): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(new Blob([bytes.slice()], { type: tipo }), {
      imageOrientation: 'from-image',
    });
  } catch {
    throw new FalloLectura(tipo === 'image/heic' ? 'foto_heic' : 'danado');
  }
}

/**
 * El texto de los códigos QR de una foto. Usa el lector del navegador si lo tiene; si no, el
 * de la app. El código de una factura es pequeño: se busca en la foto entera y por partes.
 */
export async function leerQr(bytes: Uint8Array, tipo: string): Promise<string[]> {
  const mapa = await abrirImagen(bytes, tipo);
  try {
    const cortes: [number, number, number, number][] = [
      [0, 0, 1, 1],
      // Casi siempre está abajo; después, el resto.
      [0, 0.5, 1, 0.5],
      [0, 0.25, 1, 0.5],
      [0, 0, 1, 0.5],
    ];
    const detector =
      typeof globalThis.BarcodeDetector === 'function'
        ? new globalThis.BarcodeDetector({ formats: ['qr_code'] })
        : null;
    for (const [x, y, w, h] of cortes) {
      const escala = Math.min(1, 1600 / Math.max(mapa.width * w, mapa.height * h));
      const { c, ctx } = lienzo(mapa.width * w * escala, mapa.height * h * escala);
      ctx.drawImage(
        mapa,
        mapa.width * x,
        mapa.height * y,
        mapa.width * w,
        mapa.height * h,
        0,
        0,
        c.width,
        c.height,
      );
      if (detector) {
        const vistos = await detector.detect(c).catch(() => []);
        if (vistos.length > 0) return vistos.map((v) => v.rawValue);
      }
      if (!globalThis.jsQR) await cargarGuion(`${base()}/qr.js`, false).catch(() => {});
      const p = globalThis.jsQR?.(
        ctx.getImageData(0, 0, c.width, c.height).data,
        c.width,
        c.height,
      );
      if (p?.data) return [p.data];
    }
    return [];
  } finally {
    mapa.close();
  }
}

export const entorno: Entorno = {
  abrirPdf,

  async mirarPagina(doc, n, avance) {
    const pagina = (await doc.getPage(n)) as unknown as PaginaDibujable;
    const escala = ANCHO_OCR / pagina.getViewport({ scale: 1 }).width;
    const viewport = pagina.getViewport({ scale: escala });
    const { c, ctx } = lienzo(viewport.width, viewport.height);
    await pagina.render({ canvasContext: ctx, canvas: c, viewport }).promise;
    return reconocer(c, n, avance);
  },

  async mirarImagen(bytes, tipo, avance) {
    const mapa = await abrirImagen(bytes, tipo);
    try {
      const { c, acostada } = enderezar(mapa);
      const primera = await reconocer(c, 1, (p) => avance(acostada ? p / 2 : p));
      if (letrasClaras(primera) >= (acostada ? 300 : 60)) return primera;
      // Acostada puede estar hacia cualquiera de los dos lados, y una derecha puede estar al revés.
      const otra = lienzo(c.width, c.height);
      otra.ctx.translate(c.width, c.height);
      otra.ctx.rotate(Math.PI);
      otra.ctx.drawImage(c, 0, 0);
      const alReves = await reconocer(otra.c, 1, (p) => avance(acostada ? 0.5 + p / 2 : p));
      const mejor = letrasClaras(alReves) > letrasClaras(primera) ? alReves : primera;
      if (!acostada || letrasClaras(mejor) >= 60) return mejor;
      // Un código QR grande la hizo parecer acostada.
      const derecha = await reconocer(enderezar(mapa, true).c, 1, avance);
      return letrasClaras(derecha) > letrasClaras(mejor) ? derecha : mejor;
    } finally {
      mapa.close();
    }
  },
};

/** Cuántas letras se leyeron con seguridad: una foto al revés casi no tiene. */
const letrasClaras = (trozos: readonly Trozo[]) =>
  trozos.reduce((n, x) => n + ((x.confianza ?? 0) >= 75 ? x.texto.length : 0), 0);

/** La foto con la luz pareja y los renglones derechos, al ancho con que mejor se lee. */
function enderezar(mapa: ImageBitmap, dePie = false): { c: HTMLCanvasElement; acostada: boolean } {
  const escala = Math.min(ANCHO_OCR / mapa.width, ALTO_OCR / mapa.height);
  const foto = lienzo(mapa.width * escala, mapa.height * escala);
  foto.ctx.drawImage(mapa, 0, 0, foto.c.width, foto.c.height);
  const datos = foto.ctx.getImageData(0, 0, foto.c.width, foto.c.height);
  const limpia = emparejarLuz(grisesDe(datos.data, foto.c.width, foto.c.height));
  const { grados, acostada } = inclinacion(limpia, dePie);
  const puesta = new ImageData(limpia.ancho, limpia.alto);
  for (let i = 0, j = 0; i < limpia.px.length; i++, j += 4) {
    puesta.data[j] = puesta.data[j + 1] = puesta.data[j + 2] = limpia.px[i]!;
    puesta.data[j + 3] = 255;
  }
  foto.c.width = limpia.ancho;
  foto.c.height = limpia.alto;
  foto.ctx.putImageData(puesta, 0, 0);

  const giro = ((acostada ? 90 : 0) - grados) * (Math.PI / 180);
  const sen = Math.abs(Math.sin(giro));
  const cos = Math.abs(Math.cos(giro));
  const ancho = foto.c.width * cos + foto.c.height * sen;
  const alto = foto.c.width * sen + foto.c.height * cos;
  const k = Math.min(ANCHO_OCR / ancho, ALTO_OCR / alto);
  const derecha = lienzo(ancho * k, alto * k);
  derecha.ctx.translate(derecha.c.width / 2, derecha.c.height / 2);
  derecha.ctx.rotate(giro);
  derecha.ctx.scale(k, k);
  derecha.ctx.drawImage(foto.c, -foto.c.width / 2, -foto.c.height / 2);
  // Safari no suelta la memoria de un lienzo hasta que se encoge.
  foto.c.width = foto.c.height = 0;
  return { c: derecha.c, acostada };
}
