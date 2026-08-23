/**
 * Genera el juego completo de iconos de la PWA a partir de `public/logo.png`.
 *
 * El logo de marca es un lockup horizontal (isotipo "K" + palabra "Koontar").
 * Un icono de app tiene que ser cuadrado y legible a 48px, así que usa solo el
 * isotipo: la palabra es ilegible a ese tamaño y desperdicia el lienzo.
 *
 * Produce dos familias, que NO son intercambiables:
 *   · `any`      — el isotipo ocupa casi todo el lienzo. Es lo que se ve en
 *                  escritorio y en los navegadores que no recortan.
 *   · `maskable` — Android recorta el icono a la forma del launcher (círculo,
 *                  squircle, gota…). La spec garantiza visible solo el círculo
 *                  interior del 80%, así que el isotipo se encoge al 56% y el
 *                  resto es fondo sólido. Sin esto, Android recorta las puntas
 *                  de la K.
 *
 *   node scripts/pwa/generar-iconos.cjs
 */
const path = require("node:path");
const fs = require("node:fs");
const sharp = require("sharp");

const RAIZ = path.join(__dirname, "..", "..");
const ORIGEN = path.join(RAIZ, "public", "logo.png");
const DESTINO = path.join(RAIZ, "public", "icons");

/** Caja del isotipo dentro de `logo.png` (2560×1706), medida a ojo y afinada con `trim`. */
const CAJA_ISOTIPO = { left: 355, top: 465, width: 505, height: 615 };

/** Fondo de los iconos. Blanco: el isotipo es azul con degradado y necesita contraste. */
const FONDO = "#ffffff";

const TAMANOS = [48, 72, 96, 128, 144, 152, 192, 256, 384, 512];

async function isotipoLimpio() {
  // extract y trim no se pueden encadenar en un solo pipeline de sharp
  // (el orden de operaciones no es el que uno escribe), así que van en dos pasos.
  const recorte = await sharp(ORIGEN).extract(CAJA_ISOTIPO).png().toBuffer();
  return sharp(recorte).trim({ threshold: 12 }).png().toBuffer();
}

/** Compone el isotipo centrado sobre un lienzo cuadrado opaco. */
async function componer(isotipo, lado, proporcionGlifo, salida) {
  const objetivo = Math.round(lado * proporcionGlifo);
  const glifo = await sharp(isotipo)
    .resize({ width: objetivo, height: objetivo, fit: "inside" })
    .toBuffer();
  const { width, height } = await sharp(glifo).metadata();

  await sharp({
    create: { width: lado, height: lado, channels: 4, background: FONDO },
  })
    .composite([
      {
        input: glifo,
        left: Math.round((lado - width) / 2),
        top: Math.round((lado - height) / 2),
      },
    ])
    .png({ compressionLevel: 9 })
    .toFile(salida);
}

(async () => {
  fs.mkdirSync(DESTINO, { recursive: true });
  const isotipo = await isotipoLimpio();
  const { width, height } = await sharp(isotipo).metadata();
  console.log(`Isotipo aislado: ${width}×${height}`);

  for (const lado of TAMANOS) {
    await componer(isotipo, lado, 0.82, path.join(DESTINO, `icon-${lado}.png`));
  }
  console.log(`✓ ${TAMANOS.length} iconos 'any'`);

  for (const lado of [192, 512]) {
    await componer(
      isotipo,
      lado,
      0.56,
      path.join(DESTINO, `maskable-${lado}.png`),
    );
  }
  console.log("✓ 2 iconos 'maskable' (zona segura del 80%)");

  // Apple ignora el manifest: usa <link rel="apple-touch-icon">, siempre 180px,
  // y además no respeta transparencia (la rellena de negro), de ahí el fondo opaco.
  await componer(isotipo, 180, 0.72, path.join(DESTINO, "apple-touch-icon.png"));
  console.log("✓ apple-touch-icon 180×180");

  // Favicon multi-resolución para la pestaña del navegador.
  await componer(isotipo, 32, 0.86, path.join(DESTINO, "favicon-32.png"));
  await componer(isotipo, 16, 0.9, path.join(DESTINO, "favicon-16.png"));
  console.log("✓ favicons 16/32");
})();
