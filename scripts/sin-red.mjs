#!/usr/bin/env node
// Escribe dist-web/app-sw.js con la lista de archivos de esta versión, para que Koontar abra sin
// internet. Corre después de `expo export`. El código del service worker está en
// apps/app/sin-red/app-sw.js; aquí solo se le pone la lista y la versión.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '../apps/app');
const salida = process.argv[2] ?? join(app, 'dist-web');

function* archivos(dir) {
  for (const n of readdirSync(dir)) {
    const r = join(dir, n);
    if (statSync(r).isDirectory()) yield* archivos(r);
    else yield r;
  }
}

// La app, sus letras, iconos e ilustraciones. Quedan fuera los lectores de PDF y fotos (varios MB,
// se guardan cuando alguien los usa), las capturas de la tienda y las imágenes de los correos.
const SI = [/^_expo\/static\/.*\.(js|css)$/, /^assets\/.*\.(ttf|otf|woff2?|png|webp|svg|jpg)$/];
const SUELTOS = ['index.html', 'tema.js', 'manifest.webmanifest', 'favicon.ico'];

const lista = [...archivos(salida)]
  .map((r) => relative(salida, r).split(sep).join('/'))
  .filter((r) => SUELTOS.includes(r) || SI.some((x) => x.test(r)))
  .sort();

for (const hace of ['index.html', 'tema.js', 'manifest.webmanifest'])
  if (!lista.includes(hace)) throw new Error(`Falta ${hace} en ${salida}`);
if (!lista.some((r) => r.includes('/js/web/entry'))) throw new Error('No hay app exportada');

const huella = createHash('sha256');
for (const r of lista) huella.update(r).update(readFileSync(join(salida, r)));
const version = huella.digest('hex').slice(0, 12);

const fuente = readFileSync(join(app, 'sin-red/app-sw.js'), 'utf8');
for (const marca of ["'__VERSION__'", '/* __ARCHIVOS__ */ []'])
  if (fuente.split(marca).length !== 2)
    throw new Error('La plantilla de app-sw.js cambió: revisa scripts/sin-red.mjs');
const listo = fuente
  .replace("'__VERSION__'", () => JSON.stringify(version))
  .replace('/* __ARCHIVOS__ */ []', () => JSON.stringify(lista.map((r) => `/${r}`)));
writeFileSync(join(salida, 'app-sw.js'), listo);

const peso = lista.reduce((n, r) => n + statSync(join(salida, r)).size, 0);
console.log(
  `app-sw.js: ${lista.length} archivos, ${(peso / 1e6).toFixed(1)} MB, versión ${version}`,
);
