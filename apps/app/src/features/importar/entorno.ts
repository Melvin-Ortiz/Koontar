// Lo que el lector necesita del navegador: abrir PDF con pdf.js y reconocer las letras de una
// foto con dos redes pequeñas (lectura/letras.ts), o con tesseract.js donde no corren. Todo lo
// sirve la propia app desde /lector (scripts/lector.mjs) y solo se descarga al usarlo. El
// archivo y su clave nunca salen del equipo.
import { blancoYNegro, emparejarLuz, grisesDe, inclinacion, type Grises } from './lectura/foto';
import { trozosDePalabras, type PalabraVista } from './lectura/imagen';
import type { Entorno } from './lectura/leer';
import { leerLetras, type Tensor } from './lectura/letras';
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

type Esquina = { x: number; y: number };
type Punto = {
  data: string;
  location: Record<
    'topLeftCorner' | 'topRightCorner' | 'bottomRightCorner' | 'bottomLeftCorner',
    Esquina
  >;
} | null;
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
/** Lado mayor de una foto para las redes: más grande solo gasta memoria. */
const LADO_FOTO = 2600;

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

// ------------------------------------------------------------------ las redes que leen letras

/** ¿El navegador corre las instrucciones que usan las redes? Un iPhone con iOS 16.3 o menos, no. */
const correRedes = () =>
  typeof Worker === 'function' &&
  typeof WebAssembly === 'object' &&
  WebAssembly.validate(
    new Uint8Array([
      0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253,
      15, 253, 98, 11,
    ]),
  );

type Respuesta = { id: number; datos?: Float32Array; forma?: number[]; error?: string };
type Obrero = { w: Worker; cola: Map<number, { ok(t: Tensor): void; mal(e: unknown): void }> };
let obreros: Obrero[] = [];
let descanso: ReturnType<typeof setTimeout> | undefined;
let pedidos = 0;

function despedir() {
  for (const { w, cola } of obreros) {
    w.terminate();
    for (const { mal } of cola.values()) mal(new FalloLectura('lector_no_cargo'));
  }
  obreros = [];
}

function contratar(): Obrero {
  const o: Obrero = {
    w: new Worker(`${base()}/letras/obrero.mjs`, { type: 'module' }),
    cola: new Map(),
  };
  o.w.onmessage = ({ data }: MessageEvent<Respuesta>) => {
    const p = o.cola.get(data.id);
    o.cola.delete(data.id);
    if (data.datos) p?.ok({ datos: data.datos, forma: data.forma! });
    else p?.mal(new Error(data.error ?? 'sin respuesta'));
  };
  // No se pudo descargar o abrir: nada de lo pedido va a llegar.
  o.w.onerror = despedir;
  return o;
}

/** Las letras de la imagen; en un equipo con varios núcleos, dos renglones a la vez. */
async function leerConRedes(
  c: HTMLCanvasElement,
  pagina: number,
  avance: (parte: number) => void,
): Promise<Trozo[]> {
  const cuantos = (navigator.hardwareConcurrency ?? 2) >= 6 ? 2 : 1;
  clearTimeout(descanso);
  while (obreros.length < cuantos) obreros.push(contratar());
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  const grises = grisesDe(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
  try {
    const { palabras, ancho } = await leerLetras(
      grises,
      (red, t) =>
        new Promise((ok, mal) => {
          const o = obreros.reduce((a, b) => (b.cola.size < a.cola.size ? b : a), obreros[0]!);
          if (!o) return mal(new FalloLectura('lector_no_cargo'));
          const id = ++pedidos;
          o.cola.set(id, { ok, mal });
          o.w.postMessage({ id, red, datos: t.datos, forma: t.forma });
        }),
      avance,
      cuantos,
    );
    return trozosDePalabras(palabras, pagina, 595 / ancho);
  } catch (e) {
    despedir();
    throw e;
  } finally {
    // Ocupan memoria: si no llega otra foto, se cierran.
    descanso = setTimeout(despedir, 60_000);
  }
}

// ------------------------------------------------------------------ tesseract

function pintar(ctx: CanvasRenderingContext2D, g: Grises) {
  const d = new ImageData(g.ancho, g.alto);
  for (let i = 0, j = 0; i < g.px.length; i++, j += 4) {
    d.data[j] = d.data[j + 1] = d.data[j + 2] = g.px[i]!;
    d.data[j + 3] = 255;
  }
  ctx.putImageData(d, 0, 0);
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

type Dibujo = { dibujo: CanvasImageSource; ancho: number; alto: number };

/**
 * El código QR que sirve, entre todos los de la imagen: un recibo puede traer también el de una
 * encuesta o el del wifi. Usa el lector del navegador si lo tiene; si no, el de la app.
 */
async function buscarQr(
  { dibujo, ancho, alto }: Dibujo,
  sirve: (texto: string) => boolean,
  aFondo: boolean,
): Promise<string | null> {
  const detector =
    typeof globalThis.BarcodeDetector === 'function'
      ? new globalThis.BarcodeDetector({ formats: ['qr_code'] })
      : null;
  if (!globalThis.jsQR) await cargarGuion(`${base()}/qr.js`, false).catch(() => {});
  // Entera y a dos tamaños: una borrosa se lee mejor pequeña. A fondo, por partes que se pisan
  // y con todo el detalle; en una factura casi siempre está abajo.
  const cortes: [x: number, y: number, parte: number, lado: number][] = aFondo
    ? [
        [0, 0, 1, 1100],
        ...[0.5, 0.25, 0].flatMap((y) =>
          [0.25, 0, 0.5].map((x): [number, number, number, number] => [x, y, 0.5, 1400]),
        ),
      ]
    : [
        [0, 0, 1, 1600],
        [0, 0, 1, 900],
      ];
  for (const [x, y, parte, lado] of cortes) {
    const escala = Math.min(aFondo ? 2 : 1, lado / (Math.max(ancho, alto) * parte));
    const { c, ctx } = lienzo(ancho * parte * escala, alto * parte * escala);
    ctx.drawImage(
      dibujo,
      ancho * x,
      alto * y,
      ancho * parte,
      alto * parte,
      0,
      0,
      c.width,
      c.height,
    );
    if (aFondo) {
      const g = grisesDe(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
      pintar(ctx, blancoYNegro(g, parte === 1 ? 12 : 24));
    }
    const vistos = detector ? await detector.detect(c).catch(() => []) : [];
    let si = vistos.map((v) => v.rawValue).find(sirve);
    for (let i = 0; !si && i < 3; i++) {
      const p = globalThis.jsQR?.(
        ctx.getImageData(0, 0, c.width, c.height).data,
        c.width,
        c.height,
      );
      if (!p) break;
      if (sirve(p.data)) si = p.data;
      else {
        // No era ese: se tapa y se busca otro.
        const l = p.location;
        ctx.fillStyle = 'white';
        ctx.beginPath();
        for (const q of [
          l.topLeftCorner,
          l.topRightCorner,
          l.bottomRightCorner,
          l.bottomLeftCorner,
        ])
          ctx.lineTo(q.x, q.y);
        ctx.fill();
      }
    }
    c.width = c.height = 0;
    if (si) return si;
  }
  return null;
}

export async function leerQr(
  bytes: Uint8Array,
  tipo: string,
  sirve: (texto: string) => boolean,
  aFondo = false,
): Promise<string | null> {
  const mapa = await abrirImagen(bytes, tipo);
  try {
    return await buscarQr({ dibujo: mapa, ancho: mapa.width, alto: mapa.height }, sirve, aFondo);
  } finally {
    mapa.close();
  }
}

/** El mismo código, dibujado en una página de un PDF. */
export async function leerQrPagina(
  doc: DocumentoPdf,
  n: number,
  sirve: (texto: string) => boolean,
): Promise<string | null> {
  const c = await dibujar(doc, n);
  return buscarQr({ dibujo: c, ancho: c.width, alto: c.height }, sirve, false);
}

async function dibujar(doc: DocumentoPdf, n: number): Promise<HTMLCanvasElement> {
  const pagina = (await doc.getPage(n)) as unknown as PaginaDibujable;
  const escala = ANCHO_OCR / pagina.getViewport({ scale: 1 }).width;
  const viewport = pagina.getViewport({ scale: escala });
  const { c, ctx } = lienzo(viewport.width, viewport.height);
  await pagina.render({ canvasContext: ctx, canvas: c, viewport }).promise;
  return c;
}

/** Con las redes; si este equipo no las corre o no se descargan, con tesseract. */
async function conRespaldo(
  redes: () => Promise<Trozo[]>,
  respaldo: () => Promise<Trozo[]>,
): Promise<Trozo[]> {
  if (!correRedes()) return respaldo();
  try {
    return await redes();
  } catch {
    return respaldo();
  }
}

export const entorno: Entorno = {
  abrirPdf,

  async mirarPagina(doc, n, avance) {
    const c = await dibujar(doc, n);
    return conRespaldo(
      () => leerConRedes(c, n, avance),
      () => reconocer(c, n, avance),
    );
  },

  async mirarImagen(bytes, tipo, avance) {
    const mapa = await abrirImagen(bytes, tipo);
    try {
      return await conRespaldo(
        () => {
          const k = Math.min(1, LADO_FOTO / Math.max(mapa.width, mapa.height));
          const { c, ctx } = lienzo(mapa.width * k, mapa.height * k);
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(mapa, 0, 0, c.width, c.height);
          return leerConRedes(c, 1, avance);
        },
        () => conTesseract(mapa, avance),
      );
    } finally {
      mapa.close();
    }
  },
};

/** Tesseract solo lee derecho y con la luz pareja: se prueba hacia dónde está. */
async function conTesseract(mapa: ImageBitmap, avance: (parte: number) => void): Promise<Trozo[]> {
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
}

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
  foto.c.width = limpia.ancho;
  foto.c.height = limpia.alto;
  pintar(foto.ctx, limpia);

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
