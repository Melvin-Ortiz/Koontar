/**
 * Captura las pantallas que el manifest declara y que las tiendas piden.
 *
 * ── Para qué sirven ──────────────────────────────────────────────────────
 *
 * Sin `screenshots` en el manifest, Chrome en Android ofrece la tarjeta de
 * instalación MÍNIMA: un icono y un botón. Con capturas, muestra la tarjeta
 * rica —nombre, descripción y un carrusel— que es la diferencia entre "una
 * página web quiere instalarse" y "esta es una app". Las mismas imágenes son
 * la base de la ficha de Play Store.
 *
 * Chrome exige que HAYA al menos una captura con `form_factor: "wide"` y una
 * sin él (o `narrow`); si solo hay de un tipo, ignora todas en silencio.
 *
 * ── Cómo se usa ──────────────────────────────────────────────────────────
 *
 *   npm run build && npm start          (en otra terminal)
 *   node scripts/qa/crear-sesion.cjs capturas   → copia el email/contraseña
 *   node scripts/capturar-screenshots.mjs
 *
 * Se hace contra el build de PRODUCCIÓN y con una identidad de prueba POBLADA:
 * capturas de un espacio vacío mostrarían estados vacíos, que es justo lo que
 * no hay que enseñar en una tienda.
 */
import { chromium } from "playwright";
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";
import path from "node:path";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const SALIDA = path.join("public", "screenshots");

/**
 * Tamaños. Los `narrow` usan 390×844 (iPhone 14/15, el más común) y los `wide`
 * 1280×800. Play Store pide capturas de teléfono de al menos 320 px de lado
 * corto, así que 390 sirve para las dos cosas.
 */
const VISTAS = [
  { archivo: "movil-dashboard.png", ruta: "/dashboard", ancho: 390, alto: 844, forma: "narrow" },
  { archivo: "movil-presupuesto.png", ruta: "/presupuesto", ancho: 390, alto: 844, forma: "narrow" },
  { archivo: "movil-metas.png", ruta: "/metas", ancho: 390, alto: 844, forma: "narrow" },
  { archivo: "movil-transacciones.png", ruta: "/transacciones", ancho: 390, alto: 844, forma: "narrow" },
  { archivo: "escritorio-dashboard.png", ruta: "/dashboard", ancho: 1280, alto: 800, forma: "wide" },
  { archivo: "escritorio-patrimonio.png", ruta: "/patrimonio", ancho: 1280, alto: 800, forma: "wide" },
];

mkdirSync(SALIDA, { recursive: true });

const salida = execFileSync("node", ["scripts/qa/crear-sesion.cjs", "capturas"], {
  encoding: "utf8",
});
const credenciales = JSON.parse(salida.slice(salida.indexOf("{")));

const navegador = await chromium.launch();

try {
  for (const vista of VISTAS) {
    const contexto = await navegador.newContext({
      viewport: { width: vista.ancho, height: vista.alto },
      // Escala 2 para que las capturas se vean nítidas en las fichas de tienda,
      // que se muestran en pantallas de alta densidad.
      deviceScaleFactor: 2,
      locale: "es-DO",
      timezoneId: "America/Santo_Domingo",
    });
    const pagina = await contexto.newPage();

    await pagina.goto(`${BASE}/login`);
    await pagina.locator('input[type="email"]').fill(credenciales.email);
    await pagina.locator('input[type="password"]').fill(credenciales.password);
    await pagina.getByRole("button", { name: /iniciar sesión/i }).click();
    await pagina.waitForURL(/\/dashboard/, { timeout: 30_000 });

    await pagina.goto(`${BASE}${vista.ruta}`, { waitUntil: "networkidle" });
    // Las cifras del dashboard entran con una animación de conteo y los
    // gráficos de Recharts se dibujan tras montar: capturar antes deja números
    // a medio contar y áreas vacías.
    await pagina.waitForTimeout(2500);

    const destino = path.join(SALIDA, vista.archivo);
    const crudo = await pagina.screenshot();

    // Cuantización a paleta antes de escribir. Una captura de interfaz tiene
    // pocos colores planos, así que la paleta reduce el archivo entre un 60% y
    // un 80% sin diferencia visible — y estos PNG los descarga el móvil cuando
    // Chrome muestra la tarjeta de instalación, muchas veces con datos.
    //
    // Se mantiene PNG y no WebP a propósito: Play Store solo admite PNG o JPEG
    // para las capturas de la ficha, y son los mismos archivos.
    await sharp(crudo)
      .png({ palette: true, quality: 90, effort: 8, compressionLevel: 9 })
      .toFile(destino);

    const kb = Math.round(statSync(destino).size / 1024);
    console.log(`${vista.archivo}  ${vista.ancho}×${vista.alto} (${vista.forma})  ${kb} KB`);

    await contexto.close();
  }
} finally {
  await navegador.close();
  // La identidad de prueba se borra sola: el arnés barre por dominio.
  execFileSync("node", ["scripts/qa/harness.cjs"], { encoding: "utf8" });
}

console.log(`\nListo. Las rutas ya están declaradas en src/app/manifest.ts.`);
