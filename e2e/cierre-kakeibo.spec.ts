import { test, expect } from "@playwright/test";
import { descartarFlotantesPwa, cerrarAvisoInstalacion } from "./ayudas";

/**
 * El checklist Kakeibo del cierre mensual (§5.19, paso 2).
 *
 * El paso 2 se omitía con un motivo que dejó de ser cierto: la previsualización
 * del cierre traía literalmente la advertencia *"El checklist Kakeibo se omite:
 * esa vista todavía no existe en el producto"*, escrita en julio, cuando en
 * septiembre se construyó `/presupuesto/kakeibo`. Esta prueba es la que falla si
 * alguien vuelve a dejar el paso 2 fuera del diálogo.
 *
 * NO cierra un mes. Cerrar bloquea la edición de movimientos de ese periodo, y
 * las pruebas de este fichero comparten identidad —y espacio— con las demás del
 * mismo proyecto: un cierre real las dejaría a todas sin poder registrar nada en
 * esas fechas. Se comprueba que el formulario está y que sus campos aceptan
 * texto, que es lo que faltaba; que lo escrito se guarda lo prueba `qa:crud`
 * contra la base real, releyendo la fila.
 */

test.describe("Checklist Kakeibo al cerrar el mes", () => {
  test.beforeEach(async ({ page }) => {
    await descartarFlotantesPwa(page);
  });

  test("el diálogo de cierre hace las cuatro preguntas del método", async ({ page }) => {
    await page.goto("/patrimonio");
    await cerrarAvisoInstalacion(page);

    await page.getByRole("button", { name: /cerrar mes/i }).first().click();

    // La previsualización tarda: el checklist solo se pinta cuando llega, y
    // solo si el parámetro `cierre.kakeibo.checklist` está activo.
    const checklist = page.locator("[data-checklist-kakeibo]");
    await expect(checklist).toBeVisible({ timeout: 20_000 });

    // Las cuatro, y por su texto: si alguien las reordena o las recorta, esto
    // lo dice. Son el método entero, no decoración.
    await expect(checklist.getByText(/cuánto dinero tengo/i)).toBeVisible();
    await expect(checklist.getByText(/cuánto me gustaría ahorrar/i)).toBeVisible();
    await expect(checklist.getByText(/cuánto estoy gastando/i)).toBeVisible();
    await expect(checklist.getByText(/cómo puedo mejorar/i)).toBeVisible();

    // Y son campos de texto libre, no números: la cuarta pregunta no tiene
    // respuesta calculable y fingir una traicionaría el método.
    const campos = checklist.getByRole("textbox");
    await expect(campos).toHaveCount(4);

    await campos.first().fill("Unos 45 mil entre las dos cuentas");
    await expect(campos.first()).toHaveValue("Unos 45 mil entre las dos cuentas");

    // Ninguna es obligatoria: el cierre es "sugerido, no forzoso" (§5.19) y el
    // botón de confirmar no espera a que se conteste nada.
    await expect(page.getByRole("button", { name: /confirmar|cerrar (el )?mes/i }).last()).toBeEnabled();
  });
});
