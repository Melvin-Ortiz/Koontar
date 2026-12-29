// En la app de teléfono instalada todavía no se leen PDF ni fotos (pdf.js y tesseract.js son
// del navegador). Excel, CSV, OFX y texto sí. Se dice claro en pantalla.
import type { Entorno } from './lectura/leer';
import { FalloLectura } from './lectura/tipos';

export const LEE_PDF = false;

const no = async (): Promise<never> => {
  throw new FalloLectura('solo_en_la_web');
};

export const entorno: Entorno = { abrirPdf: no, mirarPagina: no, mirarImagen: no };

export const leerQr: (bytes: Uint8Array, tipo: string) => Promise<string[]> = no;
