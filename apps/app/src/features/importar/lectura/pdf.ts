// De un PDF a pedazos de texto con su lugar en la página. Solo usa la forma del documento de
// pdf.js (sin importarlo), para probarse en Node y correr igual en el navegador.
import type { Trozo } from './tipos';

export type DocumentoPdf = {
  numPages: number;
  getPage(n: number): Promise<PaginaPdf>;
};

export type PaginaPdf = {
  getViewport(o: { scale: number }): {
    width: number;
    height: number;
    convertToViewportPoint(x: number, y: number): number[];
  };
  getTextContent(): Promise<{ items: unknown[] }>;
};

type ItemTexto = { str: string; width: number; height: number; transform: number[] };

const esTexto = (x: unknown): x is ItemTexto =>
  typeof x === 'object' && x !== null && 'str' in x && 'transform' in x;

/** El texto de una página. Lo escrito de lado (avisos al margen) se deja fuera. */
export async function trozosDePagina(pagina: PaginaPdf, numero: number): Promise<Trozo[]> {
  const vista = pagina.getViewport({ scale: 1 });
  const { items } = await pagina.getTextContent();
  const salida: Trozo[] = [];
  for (const it of items) {
    if (!esTexto(it) || it.str.trim() === '') continue;
    const [a = 1, b = 0, , , e = 0, f = 0] = it.transform;
    const largo = Math.hypot(a, b) || 1;
    const p0 = vista.convertToViewportPoint(e, f);
    const p1 = vista.convertToViewportPoint(e + (a / largo) * it.width, f + (b / largo) * it.width);
    const dx = p1[0]! - p0[0]!;
    const dy = p1[1]! - p0[1]!;
    if (Math.abs(dy) > Math.abs(dx) + 0.5) continue;
    // Los espacios de los bordes ocupan ancho: sin quitarlos, una celda "toca" a la vecina.
    const izq = it.str.length - it.str.trimStart().length;
    const der = it.str.length - it.str.trimEnd().length;
    const porLetra = Math.abs(dx) / it.str.length;
    salida.push({
      pagina: numero,
      x: Math.min(p0[0]!, p1[0]!) + izq * porLetra,
      y: p0[1]!,
      ancho: Math.abs(dx) - (izq + der) * porLetra,
      alto: it.height || largo,
      texto: it.str.trim(),
    });
  }
  return salida;
}

export async function trozosDePdf(
  doc: DocumentoPdf,
  avance?: (hechas: number, total: number) => void,
): Promise<{ trozos: Trozo[]; paginasSinTexto: number[] }> {
  const trozos: Trozo[] = [];
  const paginasSinTexto: number[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const t = await trozosDePagina(await doc.getPage(n), n);
    if (t.reduce((s, x) => s + x.texto.length, 0) < 20) paginasSinTexto.push(n);
    trozos.push(...t);
    avance?.(n, doc.numPages);
  }
  return { trozos, paginasSinTexto };
}
