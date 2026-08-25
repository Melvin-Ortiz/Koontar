import { expect, type Page } from "@playwright/test";

/**
 * Ayudas compartidas por los specs.
 *
 * Existen por dos tropiezos reales de esta suíte, los dos del mismo tipo:
 * seleccionar por una característica genérica encuentra más cosas de las que
 * uno cree.
 */

/**
 * Cierra el aviso de instalación de la PWA si está visible.
 *
 * Es un `role="dialog"` propio ("Instalar Koontar"), así que cualquier
 * `locator('[role="dialog"]')` lo captura junto al modal que se está probando y
 * revienta con "strict mode violation: resolved to 2 elements". Además flota
 * sobre la barra inferior y puede interceptar clics.
 *
 * Se cierra al principio de cada prueba que abra un panel. No se desactiva el
 * componente en modo prueba a propósito: el aviso es parte de la app real y
 * conviene que las pruebas convivan con él, no que corran en una versión
 * distinta de la interfaz.
 */
/**
 * Registra manejadores que descartan los flotantes de PWA CADA VEZ que
 * aparecen, no solo una vez al entrar.
 *
 * Descartarlos al principio no basta: el aviso de "hay una versión nueva" lo
 * dispara el service worker de forma asíncrona, así que puede materializarse a
 * mitad de una prueba —justo después de un rebuild, que es cuando corren las
 * pruebas— y taparle un botón al siguiente clic. El síntoma es un
 * `locator.click` que reintenta durante minutos contra un elemento "visible,
 * enabled and stable" que algo cubre.
 *
 * `addLocatorHandler` existe exactamente para esto: Playwright lo invoca
 * automáticamente cuando ese localizador estorba una acción, y reanuda.
 *
 * Se registra una vez por página; hay que llamarlo antes de la primera
 * navegación de cada prueba.
 */
export async function descartarFlotantesPwa(page: Page) {
  /**
   * El manejador NUNCA debe lanzar.
   *
   * Playwright vuelve a invocarlo cada vez que el localizador estorba, así que
   * un manejador que falla —porque el aviso se cerró solo entre la detección y
   * el clic, por ejemplo— entra en un ciclo de reintentos que se come el
   * timeout del test entero. El síntoma es un timeout de 3 minutos sobre una
   * aserción de 15 segundos, que no apunta a nada.
   *
   * `times` es el segundo cinturón: si algo cambia y el aviso deja de cerrarse,
   * la prueba falla por su causa real en vez de colgarse.
   */
  const registrar = (locator: ReturnType<Page["getByRole"]>, boton: RegExp) =>
    page.addLocatorHandler(
      locator,
      async () => {
        // `catch` y no `await` a secas: si el aviso se cierra solo entre que
        // Playwright lo detecta y el manejador pulsa, el clic falla y el
        // manejador NO debe propagar ese fallo.
        await locator
          .getByRole("button", { name: boton })
          .click({ timeout: 2_000 })
          .catch(() => {});
      },
      { times: 10 },
    );

  await registrar(page.getByRole("dialog", { name: /instalar koontar/i }), /ahora no/i);
  await registrar(
    page.getByRole("status").filter({ hasText: /versión nueva/i }),
    /descartar el aviso/i,
  );
}

/**
 * Cierra los flotantes de PWA si están visibles AHORA.
 *
 * Complementa a `descartarFlotantesPwa`: aquel reacciona cuando uno estorba una
 * acción; este limpia la pantalla antes de mirarla, para que una aserción sobre
 * el contenido no tropiece con un aviso encima.
 */
export async function cerrarAvisoInstalacion(page: Page) {
  const aviso = page.getByRole("dialog", { name: /instalar koontar/i });
  if (await aviso.isVisible().catch(() => false)) {
    await aviso.getByRole("button", { name: /ahora no/i }).click().catch(() => {});
    await aviso.waitFor({ state: "hidden", timeout: 3000 }).catch(() => {});
  }

  // El aviso de "hay una versión nueva" es OTRO flotante, con `role="status"`.
  // Que hubiera que cerrarlo aquí delató que no se podía cerrar: el componente
  // solo ofrecía "Actualizar", así que un usuario que no quisiera actualizar en
  // ese momento se quedaba sin la acción principal de la app, tapada por él.
  const actualizacion = page.getByRole("status").filter({ hasText: /versión nueva/i });
  if (await actualizacion.isVisible().catch(() => false)) {
    await actualizacion
      .getByRole("button", { name: /descartar el aviso/i })
      .click()
      .catch(() => {});
    await actualizacion.waitFor({ state: "hidden", timeout: 3000 }).catch(() => {});
  }
}

/**
 * Abre el panel de registro de movimiento.
 *
 * El disparador tiene texto distinto según el ancho, y eso no es un descuido de
 * la app sino de la prueba anterior: la barra inferior (`lg:hidden`) dice
 * "Registrar transacción" y la barra lateral (visible a partir de `lg`) dice
 * "Nueva transacción". Buscar solo el primero dejaba las pruebas de escritorio
 * sin encontrar nada.
 */
export async function abrirRegistro(page: Page) {
  await descartarFlotantesPwa(page);
  await page.goto("/transacciones", { waitUntil: "networkidle" });
  await cerrarAvisoInstalacion(page);

  await page
    .getByRole("button", { name: /registrar transacción|nueva transacción/i })
    .first()
    .click();

  await expect(panelMovimiento(page)).toBeVisible({ timeout: 10_000 });
}

/**
 * El panel de movimiento, identificado por su nombre accesible.
 *
 * Nunca `[role="dialog"]` a secas: ver `cerrarAvisoInstalacion`.
 */
export function panelMovimiento(page: Page) {
  return page.getByRole("dialog", { name: /agregar movimiento|editar movimiento/i });
}

export async function cerrarPanel(page: Page) {
  await page.keyboard.press("Escape");
  await panelMovimiento(page)
    .waitFor({ state: "hidden", timeout: 5000 })
    .catch(() => {});
}

/**
 * Abre un menú desplegable y espera a que su contenido aparezca, reintentando.
 *
 * Un solo `.click()` no basta bajo carga: con los cuatro proyectos corriendo a
 * la vez contra el mismo Supabase, un `router.refresh()` todavía en vuelo puede
 * remontar la fila entre el clic y la apertura, y el menú se queda cerrado.
 * Playwright reintenta la ESPERA, pero nunca vuelve a pulsar por su cuenta.
 *
 * `toPass` reintenta el par completo (pulsar + comprobar), que es la forma
 * idiomática de expresar "esta acción puede necesitar repetirse".
 */
export async function abrirMenu(page: Page, nombreDisparador: string | RegExp, nombreItem: RegExp) {
  const disparador = page.getByRole("button", { name: nombreDisparador });
  const item = page.getByRole("button", { name: nombreItem });

  await expect(async () => {
    await disparador.click();
    await expect(item).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });

  return item;
}
