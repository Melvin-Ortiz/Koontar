/**
 * Deriva los logos servidos por la app desde los máster de `Branding/`.
 *
 * Los máster son 2560×1706 px con alfa: 932 KB y 855 KB. El logo se muestra
 * como mucho a 256 px de ancho (`Wordmark size="xl"`, `w-64`) y a 320 px en el
 * trailer de registro, así que se estaban descargando ~9 veces los píxeles
 * necesarios en una app mobile-first pensada para gama de entrada.
 *
 * 800 px de ancho deja holgura para pantallas a 3x sobre el uso más grande
 * (320 × 3 = 960 → se recorta a 800 porque el logo es un lockup con mucho
 * espacio en blanco y a 800 no se distingue del original a simple vista).
 *
 * WebP con alfa y `effort: 6`. No se genera AVIF a mano: `next/image` negocia
 * el formato final por petición y ya emite AVIF donde el navegador lo acepta;
 * este archivo es solo la FUENTE que el optimizador recibe.
 *
 *   node scripts/optimizar-logos.mjs
 */
import sharp from "sharp";
import { stat } from "node:fs/promises";

const ANCHO_OBJETIVO = 800;

const DERIVADOS = [
  { origen: "Branding/logo-master.png", destino: "public/logo.webp" },
  { origen: "Branding/logo-dark-master.png", destino: "public/logo-dark.webp" },
];

const kb = (bytes) => `${Math.round(bytes / 1024)} KB`;

for (const { origen, destino } of DERIVADOS) {
  const antes = (await stat(origen)).size;

  await sharp(origen)
    .resize({ width: ANCHO_OBJETIVO, withoutEnlargement: true })
    .webp({ quality: 88, effort: 6, alphaQuality: 100 })
    .toFile(destino);

  const despues = (await stat(destino)).size;
  const reduccion = Math.round((1 - despues / antes) * 100);
  console.log(`${origen} → ${destino}: ${kb(antes)} → ${kb(despues)} (−${reduccion}%)`);
}
