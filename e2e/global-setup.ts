import { chromium, type FullConfig } from "@playwright/test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const ESTADO_SESION = path.join(__dirname, ".auth", "usuario.json");
export const DATOS_SESION = path.join(__dirname, ".auth", "datos.json");

/**
 * Crea una identidad desechable con su espacio ya poblado, inicia sesión por la
 * INTERFAZ real y guarda el estado para que los specs no repitan el login.
 *
 * El login se hace por la interfaz y no inyectando cookies a propósito: es la
 * primera cosa que hace un usuario y merece ejercitarse de verdad en cada
 * corrida. Si el login se rompe, todo lo demás debe fallar en voz alta.
 */
async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL ?? "http://localhost:3000";

  const salida = execFileSync("node", ["scripts/qa/crear-sesion.cjs"], {
    encoding: "utf8",
    cwd: path.join(__dirname, ".."),
  });

  // El cargador de .env escribe una línea informativa antes del JSON.
  const credenciales = JSON.parse(salida.slice(salida.indexOf("{")));

  fs.mkdirSync(path.dirname(ESTADO_SESION), { recursive: true });
  fs.writeFileSync(DATOS_SESION, JSON.stringify(credenciales));

  const navegador = await chromium.launch();
  const contexto = await navegador.newContext();
  const pagina = await contexto.newPage();

  await pagina.goto(`${baseURL}/login`);
  // Los <label> del formulario no están asociados a sus <input> (sin htmlFor),
  // así que `getByLabel` no los encuentra. Se seleccionan por tipo.
  await pagina.locator('input[type="email"]').fill(credenciales.email);
  await pagina.locator('input[type="password"]').fill(credenciales.password);
  await pagina.getByRole("button", { name: /iniciar sesión/i }).click();

  await pagina.waitForURL(/\/(dashboard|onboarding)/, { timeout: 30_000 });

  if (pagina.url().includes("/onboarding")) {
    throw new Error(
      "El usuario de prueba cayó en /onboarding: `crearUsuarioConEspacioListo` " +
        "dejó el espacio sin marcar como completado.",
    );
  }

  await contexto.storageState({ path: ESTADO_SESION });
  await navegador.close();
}

export default globalSetup;
