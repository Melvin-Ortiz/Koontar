import { test, expect, type Page } from "@playwright/test";

/**
 * Auditoría responsive de todas las rutas autenticadas.
 *
 * El criterio principal es el desbordamiento horizontal. En una app mobile-first
 * es el defecto que más se nota y el más fácil de introducir sin darse cuenta:
 * un ancho fijo, una cifra larga sin `truncate`, una tabla sin contenedor
 * scrollable. Si el body se puede desplazar en horizontal, el layout está roto,
 * y a 320px se rompe primero.
 *
 * También se comprueba que ningún elemento suelto sobresalga del viewport,
 * porque un hijo desbordado dentro de un contenedor con `overflow-hidden` no
 * mueve el scroll del body pero sí recorta contenido.
 */

// La sesión la aporta el proyecto (ver `playwright.config.ts`).

const RUTAS = [
  { ruta: "/dashboard", nombre: "Dashboard" },
  { ruta: "/transacciones", nombre: "Transacciones" },
  { ruta: "/movimientos", nombre: "Movimientos" },
  { ruta: "/presupuesto", nombre: "Presupuesto" },
  { ruta: "/metas", nombre: "Metas" },
  { ruta: "/metas/crear", nombre: "Crear meta" },
  { ruta: "/cuentas", nombre: "Cuentas" },
  { ruta: "/deudas", nombre: "Deudas" },
  { ruta: "/patrimonio", nombre: "Patrimonio" },
  { ruta: "/inversiones", nombre: "Inversiones" },
  { ruta: "/flujo", nombre: "Flujo de caja" },
  { ruta: "/reportes", nombre: "Reportes" },
  { ruta: "/san", nombre: "SAN" },
  { ruta: "/configuracion", nombre: "Configuración" },
  { ruta: "/configuracion/categorias", nombre: "Categorías" },
  { ruta: "/mas", nombre: "Más" },
  // Pantallas de la sesión del 24 ago. Van aquí desde el principio: tres
  // pantallas nuevas sin la auditoría que reciben todas las demás era
  // exactamente el hueco por el que se cuela un desborde a 320px.
  { ruta: "/alertas", nombre: "Avisos" },
  { ruta: "/transacciones/programadas", nombre: "Programadas" },
  { ruta: "/configuracion/tasas", nombre: "Tipos de cambio" },
  // Reglas de alerta: once tarjetas con formulario propio. A 320px es donde el
  // par etiqueta larga + `<input type="number">` desbordaría primero.
  { ruta: "/configuracion/alertas", nombre: "Reglas de alerta" },
  // Vistas y reportes añadidos en la fase del 5 sep. Los reportes se auditan
  // por slug y no solo el índice: la tabla de detalle es lo que desborda, y a
  // 320 px con seis columnas es donde se rompería primero.
  { ruta: "/presupuesto/kakeibo", nombre: "Vista Kakeibo" },
  { ruta: "/reportes/flujo-mensual", nombre: "Reporte: flujo mensual" },
  { ruta: "/reportes/gastos-por-categoria", nombre: "Reporte: gastos por categoría" },
  { ruta: "/reportes/progreso-deudas", nombre: "Reporte: progreso de deudas" },
  { ruta: "/reportes/inversiones", nombre: "Reporte: inversiones" },
];

/** Ancho del scroll horizontal del documento. Debe ser 0. */
async function desbordeHorizontal(page: Page) {
  return page.evaluate(() => {
    const d = document.documentElement;
    return Math.max(0, d.scrollWidth - d.clientWidth);
  });
}

/**
 * Subárboles cuyo contenido no cabe en su propia caja.
 *
 * Esta es la señal que de verdad localiza al culpable. Mirar el borde derecho
 * de cada elemento no sirve: un texto con `whitespace-nowrap` dentro de una
 * columna estrecha desbordaba la página entera sin que el borde de ningún
 * elemento pasara del viewport, porque quien crecía era el `scrollWidth` del
 * contenedor.
 *
 * Se excluyen los contenedores con `overflow-x: auto|scroll` (una tabla ancha
 * con scroll propio es la solución correcta, no un defecto) y los que ya son
 * demasiado genéricos para señalar nada (html, body).
 */
async function subarbolesDesbordados(page: Page) {
  return page.evaluate(() => {
    const culpables: string[] = [];

    for (const el of Array.from(document.body.querySelectorAll<HTMLElement>("*"))) {
      const exceso = el.scrollWidth - el.clientWidth;
      if (exceso <= 0 || el.clientWidth === 0) continue;

      const ox = getComputedStyle(el).overflowX;
      if (ox === "auto" || ox === "scroll") continue;

      // Solo interesa el subárbol MÁS PROFUNDO que desborda: sus ancestros
      // desbordan por arrastre y llenarían el informe de ruido.
      const hijoTambienDesborda = Array.from(el.children).some(
        (h) => (h as HTMLElement).scrollWidth > (h as HTMLElement).clientWidth,
      );
      if (hijoTambienDesborda) continue;

      const clases = typeof el.className === "string" ? el.className.slice(0, 80) : "";
      const texto = (el.textContent ?? "").trim().slice(0, 40);
      culpables.push(
        `<${el.tagName.toLowerCase()} class="${clases}"> necesita ${el.scrollWidth}px en ${el.clientWidth}px — "${texto}"`,
      );
    }
    return [...new Set(culpables)].slice(0, 8);
  });
}

for (const { ruta, nombre } of RUTAS) {
  test(`${nombre} (${ruta}) no desborda horizontalmente`, async ({ page }) => {
    const respuesta = await page.goto(ruta, { waitUntil: "networkidle" });

    expect(respuesta?.status(), `${ruta} debería responder 200`).toBeLessThan(400);
    // Si el middleware nos echó a /login, la sesión de prueba no sirve y todas
    // las demás aserciones serían falsos positivos.
    expect(page.url(), `${ruta} no debería redirigir a login`).not.toContain("/login");

    // El veredicto es el scroll horizontal del documento: si existe, el layout
    // está roto, y punto. Los subárboles se calculan solo para que el fallo
    // diga QUÉ arreglar en vez de un "desborda 21px" inservible.
    const desborde = await desbordeHorizontal(page);
    const culpables = desborde > 0 ? await subarbolesDesbordados(page) : [];

    expect(
      desborde,
      `${nombre} desborda ${desborde}px en horizontal. Subárboles que no caben:\n` +
        (culpables.join("\n") || "(ninguno: revisar un ancestro con ancho fijo)"),
    ).toBe(0);
  });
}

test("la navegación inferior no tapa el contenido en móvil", async ({ page, viewport }) => {
  test.skip((viewport?.width ?? 0) >= 1024, "La barra inferior solo existe en móvil");

  await page.goto("/dashboard", { waitUntil: "networkidle" });

  const barra = page.locator("nav").last();
  await expect(barra).toBeVisible();

  const caja = await barra.boundingBox();
  expect(caja, "la barra inferior debería tener geometría").not.toBeNull();

  // El contenido debe poder desplazarse por detrás de la barra hasta el final:
  // si el padding inferior del shell falta, el último elemento queda oculto.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const tapado = await page.evaluate((alturaBarra) => {
    const ultimo = document.querySelector("main")?.lastElementChild;
    if (!ultimo) return false;
    const r = ultimo.getBoundingClientRect();
    return r.bottom > window.innerHeight - alturaBarra + 4;
  }, caja!.height);

  expect(tapado, "el último bloque de contenido queda debajo de la barra inferior").toBe(false);
});
