import { test, expect } from "@playwright/test";
import { descartarFlotantesPwa, cerrarAvisoInstalacion } from "./ayudas";

/**
 * Pantalla de reglas de alerta (§5.13).
 *
 * `reglas_alerta` tenía contrato, catálogo y datos sembrados por espacio desde
 * la fase del 5 sep, y ni una línea de interfaz: el usuario no podía apagar un
 * aviso molesto ni mover un umbral. Esta prueba es la que fallaba antes de que
 * la pantalla existiera —la ruta daba 404— y es la que la mantiene honesta.
 *
 * Todas las aserciones miran el efecto observable después de RECARGAR, nunca el
 * resultado de la acción. Es la lección de `DESIGN-produccion-v3.md` §0: un
 * `update` de PostgREST que la RLS filtra a cero filas devuelve `error: null`,
 * así que "no dio error" no significa que se haya guardado nada.
 *
 * Ni `goto` ni `reload` esperan a `networkidle`. Con el service worker de la PWA
 * registrado, "cero conexiones durante 500 ms" puede no llegar nunca y la
 * recarga agota el timeout del test entero — pasó aquí, y el fallo apuntaba a la
 * recarga en vez de a la espera. Quien espera es cada aserción, que reintenta
 * sola; y los controles están deshabilitados hasta que la página hidrata, así
 * que un clic tampoco puede adelantarse.
 */

const RUTA = "/configuracion/alertas";

/** Localiza la tarjeta de una condición por su código del catálogo. */
const tarjeta = (page: import("@playwright/test").Page, codigo: string) =>
  page.locator(`[data-regla="${codigo}"]`);

test.describe("Reglas de alerta", () => {
  test.beforeEach(async ({ page }) => {
    await descartarFlotantesPwa(page);
  });

  test("la pantalla existe y pinta el catálogo de condiciones", async ({ page }) => {
    const respuesta = await page.goto(RUTA);

    expect(respuesta?.status(), `${RUTA} debería responder 200`).toBeLessThan(400);
    expect(page.url(), "no debería redirigir a login").not.toContain("/login");

    await cerrarAvisoInstalacion(page);

    await expect(page.getByRole("heading", { name: /reglas de alerta/i })).toBeVisible();

    // Las 11 condiciones sembradas. Se cuenta el total en vez de comprobar una:
    // si el evaluador volviera a estar cableado en SQL, `reglas_alerta` estaría
    // vacía y esta pantalla saldría con el mensaje de "todavía no hay reglas".
    await expect(page.locator("[data-regla]")).toHaveCount(11);

    // Y una en concreto, con su etiqueta del catálogo: si el embed de
    // `alerta_condiciones` se rompiera, habría tarjetas sin texto.
    await expect(tarjeta(page, "utilizacion_alta")).toContainText(/utilización de tarjeta alta/i);
  });

  test("apagar una regla sobrevive a recargar la página", async ({ page }) => {
    await page.goto(RUTA);
    await cerrarAvisoInstalacion(page);

    const interruptor = tarjeta(page, "corte_tarjeta").getByRole("switch");
    await expect(interruptor).toHaveAttribute("aria-checked", "true");

    // El interruptor solo se mueve cuando el servidor ha confirmado, asi que
    // esta espera ES la del guardado. Con una interfaz optimista habria que
    // esperar a algo inventado —un `waitForTimeout`— y la recarga de abajo
    // abortaria el POST en vuelo: se perdia la escritura y la prueba fallaba
    // señalando a la persistencia cuando el problema era la carrera.
    await interruptor.click();
    await expect(interruptor).toHaveAttribute("aria-checked", "false");

    // El paso que importa: sin recargar, esto solo probaría que un `useState`
    // cambia de valor.
    await page.reload();
    await cerrarAvisoInstalacion(page);
    await expect(tarjeta(page, "corte_tarjeta").getByRole("switch")).toHaveAttribute(
      "aria-checked",
      "false",
    );

    // Se vuelve a encender para no dejar el espacio de esta identidad con un
    // aviso apagado que otra prueba dé por encendido.
    const reencender = tarjeta(page, "corte_tarjeta").getByRole("switch");
    await reencender.click();
    await expect(reencender).toHaveAttribute("aria-checked", "true");
    await page.reload();
    await cerrarAvisoInstalacion(page);
    await expect(tarjeta(page, "corte_tarjeta").getByRole("switch")).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  test("un umbral fuera del rango del catálogo se rechaza y no se guarda", async ({ page }) => {
    await page.goto(RUTA);
    await cerrarAvisoInstalacion(page);

    const util = tarjeta(page, "utilizacion_alta");
    const campo = util.getByRole("spinbutton").first();

    const original = await campo.inputValue();

    // El catálogo declara `max: 100` para esta condición. Un `max` de HTML no
    // impide teclearlo, así que quien tiene que rechazarlo es el servidor.
    await campo.fill("150");
    await util.getByRole("button", { name: /^guardar$/i }).click();

    await expect(util.getByText(/no puede ser mayor que 100/i)).toBeVisible();

    // Y la contraprueba de que el rechazo es real y no solo un texto en rojo:
    // tras recargar, el umbral sigue siendo el de antes.
    await page.reload();
    await cerrarAvisoInstalacion(page);
    await expect(tarjeta(page, "utilizacion_alta").getByRole("spinbutton").first()).toHaveValue(
      original,
    );
  });

  test("vaciar un umbral se rechaza en vez de volver al valor por defecto", async ({ page }) => {
    // El fallo que la revisión adversarial destapó, y el peor de esta pantalla.
    //
    // `Number("")` es 0, así que el servidor atendía el campo vacío ANTES de
    // convertir... volviendo al default del catálogo. Vaciar el umbral de una
    // tarjeta puesta al 90% lo dejaba en 50, con "Guardado" en verde encima: el
    // usuario creía haber quitado el aviso y se lo había puesto más sensible.
    //
    // Y alcanzaba a más de lo que parece: un `<input type="number">` entrega
    // `""` para CUALQUIER texto ilegible, así que teclear "abc" tomaba el mismo
    // camino y la rama "debe ser un número" era inalcanzable desde aquí.
    await page.goto(RUTA);
    await cerrarAvisoInstalacion(page);

    const meta = tarjeta(page, "meta_en_riesgo");
    const campo = meta.getByRole("spinbutton").first();
    const original = await campo.inputValue();

    await campo.fill("");
    await meta.getByRole("button", { name: /^guardar$/i }).click();
    await expect(meta.getByText(/no puede quedar vacío/i)).toBeVisible();

    // Y no se guardó nada: ni el vacío, ni el default por la puerta de atrás.
    await page.reload();
    await cerrarAvisoInstalacion(page);
    await expect(tarjeta(page, "meta_en_riesgo").getByRole("spinbutton").first()).toHaveValue(
      original,
    );
  });

  test("un umbral válido sí se guarda", async ({ page }) => {
    // El par de la prueba anterior. Sin ésta, "no puede ser mayor que 100"
    // también pasaría si la pantalla no guardara nunca nada.
    //
    // Usa OTRA condición a propósito. Las pruebas de un mismo fichero corren en
    // paralelo (`fullyParallel`) y comparten la identidad —y por tanto el
    // espacio— de su proyecto: con las dos escribiendo en `utilizacion_alta`,
    // cada una veía el umbral que había puesto la otra y fallaban en cascada
    // señalando a la persistencia. El aislamiento es por regla, no por espacio.
    await page.goto(RUTA);
    await cerrarAvisoInstalacion(page);

    const util = tarjeta(page, "presupuesto_al_limite");
    const campo = util.getByRole("spinbutton").first();
    const original = await campo.inputValue();
    const nuevo = original === "80" ? "70" : "80";

    await campo.fill(nuevo);
    await util.getByRole("button", { name: /^guardar$/i }).click();
    // "Guardado" solo aparece cuando el servidor confirmó. Recargar antes
    // abortaría el POST en vuelo y la escritura se perdería.
    await expect(util.getByText(/^guardado$/i)).toBeVisible();

    await page.reload();
    await cerrarAvisoInstalacion(page);
    const tras = tarjeta(page, "presupuesto_al_limite");
    await expect(tras.getByRole("spinbutton").first()).toHaveValue(nuevo);

    await tras.getByRole("spinbutton").first().fill(original);
    await tras.getByRole("button", { name: /^guardar$/i }).click();
    await expect(tras.getByText(/^guardado$/i)).toBeVisible();
  });
});
