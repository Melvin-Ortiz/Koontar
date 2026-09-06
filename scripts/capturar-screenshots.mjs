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
 *   node scripts/capturar-screenshots.mjs
 *   npm run qa:limpiar                  (borra la identidad de demostración)
 *
 * Se hace contra el build de PRODUCCIÓN y con la identidad de
 * `scripts/qa/sembrar-demo.cjs`, no con la de `crear-sesion.cjs`.
 *
 * El cambio importa y se nota en la imagen: `crear-sesion.cjs` crea usuarios
 * llamados "QA <sello>", y el dashboard saluda con ese nombre — las capturas
 * anteriores dicen literalmente **"¡Buenos días, QA!"**. Además pone tres
 * movimientos de un solo mes, así que los gráficos de evolución salen planos y
 * /presupuesto sale en estado vacío. Servía para la tarjeta de instalación de
 * Chrome, donde las imágenes son pequeñas; no para una ficha de tienda a
 * pantalla completa, donde se lee todo.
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

const salida = execFileSync("node", ["scripts/qa/sembrar-demo.cjs"], {
  encoding: "utf8",
});
const credenciales = JSON.parse(salida.slice(salida.indexOf("{")));

const navegador = await chromium.launch();

/**
 * Se inicia sesión UNA vez y se reutiliza el estado en las seis vistas.
 *
 * Antes cada vista abría su contexto y volvía a entrar con usuario y
 * contraseña: seis `signInWithPassword` seguidos contra el mismo usuario en
 * pocos segundos. A partir del quinto, Auth empezaba a devolver la sesión sin
 * validar y la página rebotaba a `/login` — la corrida moría con un
 * `waitForURL: Timeout` que apuntaba a la navegación, no a la causa.
 *
 * Es la misma firma que los 51 fallos transitorios de autenticación que
 * `PENDIENTES.md` daba por irreproducibles ("redirige a /login"), y aquí sí se
 * reprodujo: seis intentos bastan. No es un fallo de la aplicación, es que
 * nadie tiene por qué entrar seis veces para ver seis pantallas.
 */
const contextoLogin = await navegador.newContext({ locale: "es-DO" });
const paginaLogin = await contextoLogin.newPage();
await paginaLogin.goto(`${BASE}/login`);
await paginaLogin.locator('input[type="email"]').fill(credenciales.email);
await paginaLogin.locator('input[type="password"]').fill(credenciales.password);
await paginaLogin.getByRole("button", { name: /iniciar sesión/i }).click();
await paginaLogin.waitForURL(/\/dashboard/, { timeout: 30_000 });
const sesion = await contextoLogin.storageState();
await contextoLogin.close();

try {
  for (const vista of VISTAS) {
    const contexto = await navegador.newContext({
      viewport: { width: vista.ancho, height: vista.alto },
      // Escala 2 para que las capturas se vean nítidas en las fichas de tienda,
      // que se muestran en pantallas de alta densidad.
      deviceScaleFactor: 2,
      locale: "es-DO",
      timezoneId: "America/Santo_Domingo",
      storageState: sesion,
    });
    const pagina = await contexto.newPage();

    await pagina.goto(`${BASE}${vista.ruta}`, { waitUntil: "networkidle" });

    // Si la sesión no viajó, lo que se capturaría es la pantalla de login — y
    // seis capturas de un formulario de acceso pasarían por buenas hasta que
    // alguien las mirase.
    if (new URL(pagina.url()).pathname.startsWith("/login")) {
      throw new Error(`La sesión no llegó a ${vista.ruta}: se capturaría el login.`);
    }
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
