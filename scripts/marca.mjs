// Pone en la app una de las versiones del logo guardadas en Branding/.
//   npm run marca                   dice cuál está puesta
//   npm run marca -- doblada        pone la cinta doblada
//   npm run marca -- cinta-fluida   vuelve a la cinta fluida
// Cada versión trae las mismas piezas con el mismo nombre, así que cambiar es copiarlas.
import { copyFileSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const DESTINOS = {
  images: 'apps/app/assets/images',
  marca: 'apps/app/assets/marca',
  correo: 'apps/app/public/correo',
  iconos: 'apps/app/public/iconos',
};
const VERSIONES = ['cinta-fluida', 'doblada'];

const piezas = (version) =>
  Object.entries(DESTINOS).flatMap(([carpeta, destino]) =>
    readdirSync(join(RAIZ, 'Branding', version, carpeta)).map((archivo) => ({
      de: join(RAIZ, 'Branding', version, carpeta, archivo),
      a: join(RAIZ, destino, archivo),
    })),
  );
const puesta = (version) =>
  piezas(version).every(({ de, a }) => {
    try {
      return readFileSync(de).equals(readFileSync(a));
    } catch {
      return false;
    }
  });

const pedida = process.argv[2];
if (!pedida) {
  console.log(VERSIONES.find(puesta) ?? 'Ninguna completa: corre npm run marca -- cinta-fluida');
} else if (!VERSIONES.includes(pedida)) {
  console.error(`No existe "${pedida}". Hay: ${VERSIONES.join(', ')}.`);
  process.exit(1);
} else {
  for (const { de, a } of piezas(pedida)) copyFileSync(de, a);
  console.log(`Logo "${pedida}" puesto en la app, los íconos y los correos.`);
}
