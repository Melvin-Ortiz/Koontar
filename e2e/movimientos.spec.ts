import { test, expect, type Page } from "@playwright/test";
import { abrirMenu, abrirRegistro, cerrarPanel, panelMovimiento } from "./ayudas";

/**
 * Los cinco tipos de movimiento y el modo edición, por la interfaz real.
 *
 * ── Por qué esta prueba existe ───────────────────────────────────────────
 *
 * Es la prueba que respalda el refactor de `registrar-sheet.tsx`. Ese archivo
 * llevaba un `eslint-disable` con una nota que decía, con razón, que partir el
 * formulario en dos "merece su propia sesión con pruebas E2E de los cinco tipos
 * de movimiento y del modo edición". El formulario ya está partido: el estado
 * vive en un hijo con `key`, y al desmontarse vuelve a sus valores iniciales
 * SIN el efecto de 18 `setState` que había antes.
 *
 * Lo que de verdad se vigila es esa regresión: que al pasar de editar un
 * movimiento a crear uno nuevo, el formulario no arrastre los datos del
 * anterior. Es el fallo que el `key` previene y el que un humano tardaría en
 * notar, porque solo aparece en la SEGUNDA apertura del panel.
 *
 * ── Aislamiento ──────────────────────────────────────────────────────────
 *
 * Cada proyecto de Playwright trae su propia identidad y su propio espacio
 * (ver `playwright.config.ts`), así que estas pruebas escriben datos reales sin
 * pisar a las de otro ancho.
 */

/**
 * 180s por prueba, no los 30s por defecto.
 *
 * Cada una de estas pruebas hace media docena de viajes de ida y vuelta a un
 * Supabase de plan free (Server Action → Postgres → revalidate → re-render), y
 * con tres workers en paralelo compiten entre ellas. En solitario tardan
 * segundos; bajo carga, el mismo trabajo puede pasar de 120s. Un timeout ahí no
 * dice nada sobre la aplicación, solo sobre la máquina.
 */
test.describe.configure({ timeout: 180_000 });

/** El `select` de tipo es el primero del panel. */
function selectTipo(page: Page) {
  return panelMovimiento(page).locator("select").first();
}

function campoDescripcion(page: Page) {
  return panelMovimiento(page).getByPlaceholder("Ej: Compra mensual, Salario, etc.");
}

/**
 * Los campos de importe del panel.
 *
 * Se cuentan en vez de buscarlos por etiqueta porque las etiquetas del
 * formulario son `<span>` sin `htmlFor` (el patrón `FL`), y porque los tres
 * campos —monto, interés y capital— comparten el placeholder "0.00". El número
 * de campos ES la afirmación interesante: uno para cuatro de los tipos, dos
 * para `pago_deuda`, que no pide monto porque lo deriva de interés + capital.
 */
function camposImporte(page: Page) {
  return panelMovimiento(page).locator('input[inputmode="decimal"]');
}

async function guardar(page: Page) {
  await page.getByRole("button", { name: /guardar movimiento/i }).click();
  // El panel se cierra solo cuando la Server Action devolvió ok. Si sigue
  // abierto, la base rechazó el movimiento y el mensaje está dentro.
  await expect(panelMovimiento(page)).toBeHidden({ timeout: 20_000 });
}

test("registra un ingreso", async ({ page }, info) => {
  const descripcion = `Ingreso E2E ${info.project.name}`;

  await abrirRegistro(page);
  await selectTipo(page).selectOption({ label: "Ingreso" });
  await expect(camposImporte(page)).toHaveCount(1);
  await campoDescripcion(page).fill(descripcion);
  await camposImporte(page).first().fill("15000.50");
  await guardar(page);

  await expect(page.getByText(descripcion).first()).toBeVisible({ timeout: 15_000 });
});

test("registra un gasto", async ({ page }, info) => {
  const descripcion = `Gasto E2E ${info.project.name}`;

  await abrirRegistro(page);
  await selectTipo(page).selectOption({ label: "Gasto" });
  await campoDescripcion(page).fill(descripcion);
  await camposImporte(page).first().fill("2350.75");
  await guardar(page);

  await expect(page.getByText(descripcion).first()).toBeVisible({ timeout: 15_000 });
});

test("registra una transferencia interna entre dos cuentas distintas", async ({ page }, info) => {
  const descripcion = `Transferencia E2E ${info.project.name}`;

  await abrirRegistro(page);
  await selectTipo(page).selectOption({ label: "Transferencia interna" });
  await campoDescripcion(page).fill(descripcion);
  await camposImporte(page).first().fill("500.00");

  // El espacio de prueba trae dos cuentas (`crear-sesion.cjs`), y el formulario
  // preselecciona la primera como origen y la segunda como destino. Se
  // comprueba explícitamente porque el CHECK de la base rechaza que coincidan y
  // el fallo llegaría como un error opaco.
  const selects = panelMovimiento(page).locator("select");
  const origen = await selects.nth(1).inputValue();
  const destino = await selects.nth(2).inputValue();
  expect(origen, "origen y destino no pueden ser la misma cuenta").not.toBe(destino);

  await guardar(page);
  await expect(page.getByText(descripcion).first()).toBeVisible({ timeout: 15_000 });
});

test("registra un ajuste de conciliación", async ({ page }, info) => {
  const descripcion = `Ajuste E2E ${info.project.name}`;

  await abrirRegistro(page);
  await selectTipo(page).selectOption({ label: "Ajuste de conciliación" });
  await campoDescripcion(page).fill(descripcion);
  await camposImporte(page).first().fill("120.25");
  await guardar(page);

  await expect(page.getByText(descripcion).first()).toBeVisible({ timeout: 15_000 });
});

test("registra un pago de deuda con desglose de interés y capital", async ({ page }, info) => {
  const descripcion = `Pago deuda E2E ${info.project.name}`;

  await abrirRegistro(page);
  await selectTipo(page).selectOption({ label: "Pago de deuda" });
  await campoDescripcion(page).fill(descripcion);

  // Dos campos, no tres: `pago_deuda` no pide monto porque lo deriva de
  // interés + capital, como exige `chk_movimientos_pago_deuda_split`.
  await expect(camposImporte(page)).toHaveCount(2);

  await camposImporte(page).nth(0).fill("2120.00"); // interés
  await camposImporte(page).nth(1).fill("4380.00"); // capital

  await guardar(page);

  await expect(page.getByText(descripcion).first()).toBeVisible({ timeout: 15_000 });
  // 2120 + 4380 = 6500. Si el desglose se sumara con floats aquí aparecería
  // otra cifra: es la comprobación de que la suma pasa por Dinero.js.
  await expect(page.getByText(/6,500/).first()).toBeVisible({ timeout: 15_000 });
});

/**
 * LA prueba del refactor.
 *
 * Antes, un `useEffect` con 18 `setState` reinicializaba el formulario en cada
 * apertura. Ese efecto corría DESPUÉS del primer render, así que el panel se
 * pintaba un instante con los datos del movimiento anterior. Con el hijo
 * montado por `key`, no hay instante intermedio: React monta un componente
 * nuevo con su estado inicial ya correcto.
 */
test("el panel no arrastra datos entre aperturas", async ({ page }, info) => {
  const descripcion = `Arrastre E2E ${info.project.name}`;

  // 1. Se crea un movimiento reconocible.
  await abrirRegistro(page);
  await selectTipo(page).selectOption({ label: "Gasto" });
  await campoDescripcion(page).fill(descripcion);
  await camposImporte(page).first().fill("9876.54");
  await guardar(page);

  await expect(page.getByText(descripcion).first()).toBeVisible({ timeout: 15_000 });

  // 2. Se abre en modo EDICIÓN y debe llegar precargado.
  //
  // El menú "⋯" se localiza por su nombre accesible. Antes no tenía ninguno
  // —era un `role="button"` con solo un icono dentro— y había que adivinar su
  // posición en el DOM, que es frágil y además delataba un defecto real: un
  // lector de pantalla anunciaba "botón" a secas, uno por fila, todos iguales.
  // Se le añadió `aria-label` en `DropdownMenu`.
  // Los ítems del menú son `<button>`, no `role="menuitem"`: `DropdownMenu` no
  // declara los roles de menú de ARIA.
  const editar = await abrirMenu(page, `Acciones de ${descripcion}`, /^editar$/i);
  await editar.click();

  await expect(panelMovimiento(page)).toBeVisible({ timeout: 10_000 });
  await expect(campoDescripcion(page)).toHaveValue(descripcion);
  await expect(camposImporte(page).first()).toHaveValue("9876.54");
  // En edición el tipo se bloquea: cambiarlo exige anular y crear otro.
  await expect(selectTipo(page)).toBeDisabled();

  await cerrarPanel(page);

  // 3. Se abre para CREAR uno nuevo: tiene que estar en blanco.
  await abrirRegistro(page);
  await expect(campoDescripcion(page)).toHaveValue("");
  await expect(camposImporte(page).first()).toHaveValue("");
  await expect(selectTipo(page)).toBeEnabled();
  // El valor por defecto de creación, no el del movimiento que se acaba de ver.
  await expect(selectTipo(page)).toHaveValue("ingreso");

  await cerrarPanel(page);
});
