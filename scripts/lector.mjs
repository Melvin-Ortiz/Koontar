#!/usr/bin/env node
// Copia a apps/app/public/lector las piezas que leen PDF y fotos en el navegador: pdf.js, las
// redes que leen letras (apps/app/lector) con onnxruntime-web, y tesseract.js para los equipos
// donde esas redes no corren. Las sirve la propia app (no un CDN ajeno) y se
// descargan solo cuando alguien importa un PDF o una foto. Corre antes de `web` y `export:web`.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '../apps/app');
const pedir = createRequire(join(app, 'package.json'));
const carpeta = (paquete, desde = pedir) => dirname(desde.resolve(`${paquete}/package.json`));

const pdf = carpeta('pdfjs-dist');
const tesseract = carpeta('tesseract.js');
const nucleo = carpeta('tesseract.js-core', createRequire(join(tesseract, 'package.json')));
const datos = carpeta('@tesseract.js-data/spa');

const qr = carpeta('jsqr');
const redes = join(app, 'lector');
const ort = join(dirname(pedir.resolve('onnxruntime-web')), '..');

const salida = join(app, 'public/lector');
rmSync(salida, { recursive: true, force: true });
mkdirSync(salida, { recursive: true });

const copias = [
  // La versión "legacy" también corre en teléfonos con navegadores de hace unos años.
  [join(pdf, 'legacy/build/pdf.min.mjs'), 'pdf.min.mjs'],
  [join(pdf, 'legacy/build/pdf.worker.min.mjs'), 'pdf.worker.min.mjs'],
  [join(pdf, 'standard_fonts'), 'fuentes'],
  [join(pdf, 'cmaps'), 'cmaps'],
  [join(pdf, 'wasm'), 'wasm'],
  [join(tesseract, 'dist/tesseract.min.js'), 'tesseract.min.js'],
  [join(tesseract, 'dist/worker.min.js'), 'tesseract.worker.min.js'],
  ...['-lstm', '-simd-lstm', '-relaxedsimd-lstm'].map((v) => [
    join(nucleo, `tesseract-core${v}.wasm.js`),
    `nucleo/tesseract-core${v}.wasm.js`,
  ]),
  ...['renglones.onnx', 'letras.onnx', 'obrero.mjs'].map((f) => [join(redes, f), `letras/${f}`]),
  [join(redes, 'LICENCIA.txt'), 'LICENCIA-letras.txt'],
  ...['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'].map((f) => [
    join(ort, 'dist', f),
    `letras/ort/${f}`,
  ]),
  // El código QR de las facturas, en navegadores que no lo leen solos (iPhone, Firefox).
  [join(qr, 'dist/jsQR.js'), 'qr.js'],
  [join(qr, 'LICENSE'), 'LICENCIA-qr.txt'],
  [join(pdf, 'LICENSE'), 'LICENCIA-pdfjs.txt'],
  [join(nucleo, 'LICENSE'), 'LICENCIA-tesseract.txt'],
  [join(datos, '4.0.0_best_int/spa.traineddata.gz'), 'idioma/spa.traineddata.gz'],
];
for (const [de, a] of copias) {
  if (!existsSync(de)) throw new Error(`Falta ${de}. Corre npm ci.`);
  mkdirSync(dirname(join(salida, a)), { recursive: true });
  // quickjs corre el JavaScript que traiga un PDF: aquí nunca se usa, así que no se publica.
  cpSync(de, join(salida, a), { recursive: true, filter: (f) => !/quickjs/i.test(f) });
}

// pdf.js es un módulo y el empaquetador de Expo no sabe importar una dirección: este
// archivito lo carga y lo deja a mano para features/importar/entorno.ts.
writeFileSync(
  join(salida, 'cargar-pdf.mjs'),
  "import * as pdfjs from './pdf.min.mjs';\nglobalThis.koontarPdfjs = pdfjs;\n",
);
