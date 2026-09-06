import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { cerrarAvisoInstalacion, descartarFlotantesPwa } from "./ayudas";

/**
 * El wizard de onboarding, recorrido por la interfaz real.
 *
 * ── Por qué esta prueba existe ───────────────────────────────────────────
 *
 * El arnés de QA se SALTA el wizard: `crearUsuarioConEspacioListo` llama
 * directamente al RPC `completar_onboarding_inicial`. Eso está bien para que
 * los demás módulos no paguen 7 pantallas de setup, pero dejaba el wizard —el
 * primer flujo que ve cualquier usuario nuevo— sin una sola prueba. Si se
 * rompía, nada lo detectaba: todas las demás pruebas seguían en verde porque
 * ninguna pasa por él.
 *
 * ── Dónde arranca de verdad el wizard ────────────────────────────────────
 *
 * En la pantalla del NOMBRE, no en la de bienvenida. El trigger
 * `on_auth_user_created` crea el espacio al registrarse, así que al llegar a
 * `/onboarding` ya existe uno y la página reanuda desde `onboarding_progress`,
 * cuyo valor por defecto es 'nombre' (índice 2). `pantalla-bienvenida.tsx`
 * queda inalcanzable por este camino — anotado en PENDIENTES.md como hallazgo,
 * no "arreglado" aquí: qué hacer con esa pantalla es decisión de producto.
 *
 * ── Aislamiento ──────────────────────────────────────────────────────────
 *
 * No usa la sesión del proyecto: esas identidades ya tienen el onboarding
 * completado y `/onboarding` las redirige a `/dashboard`. Cada test crea su
 * propia identidad recién nacida y la limpia el barrido del teardown.
 */

// Anula la sesión que inyecta el proyecto: aquí hay que empezar sin sesión,
// como un usuario que acaba de registrarse.
test.use({ storageState: { cookies: [], origins: [] } });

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

function crearUsuarioNuevo(etiqueta: string) {
  const salida = execFileSync("node", ["scripts/qa/crear-usuario-nuevo.cjs", etiqueta], {
    encoding: "utf8",
    cwd: path.join(__dirname, ".."),
  });
  return JSON.parse(salida.slice(salida.indexOf("{"))) as {
    email: string;
    password: string;
    espacioId: string;
  };
}

async function entrar(page: Page, usuario: { email: string; password: string }) {
  await descartarFlotantesPwa(page);
  await page.goto("/login");
  await page.locator('input[type="email"]').fill(usuario.email);
  await page.locator('input[type="password"]').fill(usuario.password);
  await page.getByRole("button", { name: /iniciar sesión/i }).click();

  // Un espacio sin onboarding DEBE caer en el wizard. Si esto falla es que el
  // middleware dejó entrar al dashboard a un espacio vacío, que es peor que un
  // wizard roto: el usuario vería un dashboard sin categorías ni cuentas.
  await page.waitForURL(/\/onboarding/, { timeout: 30_000 });
  await cerrarAvisoInstalacion(page);
}

const continuar = (page: Page) => page.getByRole("button", { name: /^continuar$/i }).click();

test("un usuario nuevo completa el wizard y llega al dashboard", async ({ page }, info) => {
  // La etiqueta lleva el proyecto: los cuatro anchos corren a la vez y cada uno
  // necesita su propia identidad.
  const usuario = crearUsuarioNuevo(`onboarding-${info.project.name}`);
  await entrar(page, usuario);

  // ── Pantalla de bienvenida (si está presente) ──
  const botonComenzar = page.getByRole("button", { name: /comenzar/i });
  if (await botonComenzar.isVisible({ timeout: 4000 }).catch(() => false)) {
    await botonComenzar.click();
  }

  // ── Nombre del espacio ──
  const campoNombre = page.getByPlaceholder("Mis finanzas personales");
  await expect(campoNombre).toBeVisible({ timeout: 15_000 });
  await campoNombre.fill("Finanzas de prueba");
  await continuar(page);

  // ── País ──
  await expect(page.getByRole("heading", { name: /en qué país/i })).toBeVisible({
    timeout: 15_000,
  });
  // Se acepta el país por defecto (RD): elegir otro ejercita el selector, no el
  // wizard, y aquí se prueba el wizard.
  await continuar(page);

  // ── Frecuencia de ingresos ──
  await expect(page.getByRole("heading", { name: /con qué frecuencia/i })).toBeVisible({
    timeout: 15_000,
  });
  await continuar(page);

  // ── Primera cuenta ──
  await expect(page.getByRole("heading", { name: /dónde administras/i })).toBeVisible({
    timeout: 15_000,
  });
  await page.getByPlaceholder("Ej: Cuenta Nomina Popular").fill("Cuenta de prueba");
  await continuar(page);

  // ── Saldo de partida ──
  await expect(page.getByRole("heading", { name: /cuánto dinero tienes/i })).toBeVisible({
    timeout: 15_000,
  });
  await page.getByPlaceholder("0.00").fill("32500.75");
  await page.getByRole("button", { name: /guardar saldo de partida/i }).click();

  // ── Transición y salida al dashboard ──
  // La pantalla de transición es una animación con redirección automática; se
  // espera al destino, que es lo que de verdad importa.
  await page.waitForURL(/\/dashboard/, { timeout: 45_000 });

  // El wizard "termina" solo si dejó el espacio utilizable. Se comprueban las
  // dos cosas que el usuario notaría rotas de inmediato.
  await page.goto("/cuentas", { waitUntil: "networkidle" });
  await expect(page.getByText("Cuenta de prueba").first()).toBeVisible({ timeout: 15_000 });

  // Sin categorías sembradas no se puede registrar un gasto: es el fallo que
  // `DESIGN-fase5.md` documentó como "un espacio recién creado nace VACÍO".
  await page.goto("/configuracion/categorias", { waitUntil: "networkidle" });
  await expect(page.locator("main")).not.toContainText(/no tienes categorías/i);
});

test("salir a mitad del wizard no pierde lo ya escrito", async ({ page }, info) => {
  const usuario = crearUsuarioNuevo(`reanuda-${info.project.name}`);
  await entrar(page, usuario);

  // ── Pantalla de bienvenida (si está presente) ──
  const botonComenzar = page.getByRole("button", { name: /comenzar/i });
  if (await botonComenzar.isVisible({ timeout: 4000 }).catch(() => false)) {
    await botonComenzar.click();
  }

  const campoNombre = page.getByPlaceholder("Mis finanzas personales");
  await expect(campoNombre).toBeVisible({ timeout: 15_000 });
  await campoNombre.fill("Espacio a medias");
  await continuar(page);

  // Llegó a la pantalla de país. Se simula cerrar el navegador y volver.
  await expect(page.getByRole("heading", { name: /en qué país/i })).toBeVisible({
    timeout: 15_000,
  });

  await page.goto("/dashboard");

  // El middleware devuelve al wizard: un espacio sin terminar no puede entrar
  // al dashboard por ningún camino.
  await page.waitForURL(/\/onboarding/, { timeout: 30_000 });
  await cerrarAvisoInstalacion(page);

  // Y lo tecleado sigue ahí.
  //
  // `onboarding_progress.current_screen` guarda el paso COMPLETADO, no el
  // siguiente, así que se reanuda en la pantalla del nombre con el valor ya
  // cargado — no en la de país. Lo que importa, y lo que esta prueba fija, es
  // que no se vuelve a empezar de cero: perder el progreso es la forma más
  // rápida de que alguien abandone el registro.
  await expect(page.getByPlaceholder("Mis finanzas personales")).toHaveValue("Espacio a medias", {
    timeout: 15_000,
  });
});

test("el saldo de partida se guarda tal cual se teclea, no multiplicado", async ({ page }, info) => {
  // Encontrado tecleando de verdad en producción, no llamando al RPC del
  // arnés: `balanceInitial` arrancaba en "0" en vez de "", y ese string llega
  // a `PantallaSaldo` como el valor INICIAL de un `<input>` controlado. Un "0"
  // ahí no es un placeholder — es texto real ya escrito, con el cursor situado
  // al PRINCIPIO del campo tras el clic. Cada dígito que el usuario tecleaba se
  // insertaba ANTES de ese "0" fantasma: querer escribir "50000" dejaba
  // "500000" (×10).
  //
  // La razón de que nadie lo viera antes: la otra prueba de este archivo usa
  // `.fill()`, que escribe el valor final de una sola vez y nunca pasa por el
  // estado intermedio donde vivía el fallo. Aquí se teclea CARÁCTER A
  // CARÁCTER con `page.keyboard.insertText`, que es justo lo que `.fill()` no
  // hace y lo que cualquier persona hace de verdad.
  const usuario = crearUsuarioNuevo(`saldo-${info.project.name}`);
  await entrar(page, usuario);

  const botonComenzar = page.getByRole("button", { name: /comenzar/i });
  if (await botonComenzar.isVisible({ timeout: 4000 }).catch(() => false)) {
    await botonComenzar.click();
  }

  await page.getByPlaceholder("Mis finanzas personales").fill("Espacio saldo");
  await continuar(page);
  await expect(page.getByRole("heading", { name: /en qué país/i })).toBeVisible({ timeout: 15_000 });
  await continuar(page);
  await expect(page.getByRole("heading", { name: /con qué frecuencia/i })).toBeVisible({ timeout: 15_000 });
  await continuar(page);
  await expect(page.getByRole("heading", { name: /dónde administras/i })).toBeVisible({ timeout: 15_000 });
  await page.getByPlaceholder("Ej: Cuenta Nomina Popular").fill("Cuenta saldo");
  await continuar(page);
  await expect(page.getByRole("heading", { name: /cuánto dinero tienes/i })).toBeVisible({ timeout: 15_000 });

  const campo = page.getByPlaceholder("0.00");

  // El campo debe estar REALMENTE vacío, no con un "0" escondido del mismo
  // color que un valor tecleado.
  await expect(campo).toHaveValue("");

  await campo.click();
  for (const caracter of "32500.75") {
    await page.keyboard.insertText(caracter);
  }
  await expect(campo).toHaveValue("32500.75");

  await page.getByRole("button", { name: /guardar saldo de partida/i }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 45_000 });

  // Y el saldo que llega a la cuenta real es el tecleado, no una versión
  // multiplicada o con dígitos insertados en medio.
  await page.goto("/cuentas", { waitUntil: "networkidle" });
  await expect(page.getByText("Cuenta saldo").first()).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("main")).toContainText("32,500.75");
});
