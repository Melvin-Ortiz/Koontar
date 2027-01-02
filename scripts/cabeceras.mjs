#!/usr/bin/env node
// Escribe dist-web/_headers para Cloudflare con las mismas cabeceras de vercel.json, para que las
// reglas de seguridad y de caché vivan en un solo sitio. Vercel no usa este archivo.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const salida = process.argv[2] ?? join(raiz, 'apps/app/dist-web');
const { headers } = JSON.parse(readFileSync(join(raiz, 'vercel.json'), 'utf8'));

const bloques = headers.map(({ source, headers: h }) => {
  const ruta = source.replace(/\(\.\*\)$/, '*');
  if (/[()|?]/.test(ruta)) throw new Error(`Cloudflare no entiende esta ruta: ${source}`);
  const lineas = h.map(({ key, value }) => `  ${key}: ${value}`);
  const larga = lineas.find((l) => l.length > 2000);
  if (larga) throw new Error(`Cabecera de más de 2000 letras en ${source}`);
  return [ruta, ...lineas].join('\n');
});
writeFileSync(join(salida, '_headers'), `${bloques.join('\n\n')}\n`);
console.log(`_headers: ${bloques.length} reglas`);
