// En la app de teléfono instalada todavía no se leen PDF ni fotos (pdf.js y las redes que
// leen letras corren en el navegador). Excel, CSV, OFX y texto sí. Se dice claro en pantalla.
import type { Entorno } from './lectura/leer';
import type { DocumentoPdf } from './lectura/pdf';
import { FalloLectura } from './lectura/tipos';

export const LEE_PDF = false;

const no = async (): Promise<never> => {
  throw new FalloLectura('solo_en_la_web');
};

export const entorno: Entorno = { abrirPdf: no, mirarPagina: no, mirarImagen: no };

type Sirve = (texto: string) => boolean;
export const leerQr: (
  bytes: Uint8Array,
  tipo: string,
  sirve: Sirve,
  aFondo?: boolean,
) => Promise<string | null> = no;
export const leerQrPagina: (doc: DocumentoPdf, n: number, sirve: Sirve) => Promise<string | null> =
  no;
