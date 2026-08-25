import { chromium, type FullConfig } from "@playwright/test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const DIR_AUTH = path.join(__dirname, ".auth");

/** Estado de sesión de un proyecto de Playwright. */
export function estadoSesion(proyecto: string) {
  return path.join(DIR_AUTH, `${proyecto}.json`);
}

/** Credenciales y espacio de un proyecto, por si un spec necesita el id. */
export function datosSesion(proyecto: string) {
  return path.join(DIR_AUTH, `${proyecto}-datos.json`);
}

/**
 * Crea UNA identidad desechable POR PROYECTO de Playwright, con su espacio ya
 * poblado, e inicia sesión por la INTERFAZ real.
 *
 * ── Por qué una identidad por proyecto y no una compartida ───────────────
 *
 * Antes los cuatro proyectos (320, 375, 768, 1280) compartían un solo usuario.
 * Abrir modales implica pulsar botones que MUTAN datos reales, así que en
 * paralelo se pisaban entre sí: `modales.spec.ts` daba 10/10 en verde en
 * solitario y 29 rojos al paralelizar. La solución de entonces fue serializar,
 * con el coste de ~8 minutos de corrida.
 *
 * Con un espacio por proyecto, la RLS por `espacio_id` hace el aislamiento: un
 * proyecto no puede ni ver los datos de otro, así que ya no hay nada que
 * serializar. Vuelve el paralelo real.
 *
 * El login se hace por la interfaz y no inyectando cookies a propósito: es la
 * primera cosa que hace un usuario y merece ejercitarse de verdad en cada
 * corrida. Si el login se rompe, todo lo demás debe fallar en voz alta.
 */
async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use?.baseURL ?? "http://localhost:3000";

  fs.mkdirSync(DIR_AUTH, { recursive: true });

  // ── ¿Estamos hablando con Koontar? ──
  //
  // `reuseExistingServer` reutiliza lo que ya escuche en el puerto, y si es OTRA
  // aplicación la suite corre entera contra ella. No es hipotético: pasó con un
  // proyecto distinto ocupando el 3000, y el síntoma es una cascada de fallos
  // que no apuntan a ninguna parte. Un fallo temprano y explícito cuesta un
  // segundo y ahorra la tarde.
  const manifiesto = await fetch(`${baseURL}/manifest.webmanifest`).then(
    (r) => (r.ok ? r.json() : null),
    () => null,
  );

  if (manifiesto?.short_name !== "Koontar") {
    throw new Error(
      `En ${baseURL} no responde Koontar sino «${manifiesto?.short_name ?? "algo sin manifest"}».\n` +
        "Otra aplicación ocupa el puerto. Levanta Koontar en otro con:\n" +
        "  npm start -- --port 3100\n" +
        "  E2E_BASE_URL=http://localhost:3100 npm run test:e2e",
    );
  }

  const navegador = await chromium.launch();

  try {
    // Las identidades se crean en serie: `crear-sesion.cjs` arranca un proceso
    // de Node con conexión propia a Postgres, y cuatro a la vez agotan el pool
    // del proyecto Supabase antes de que ninguna termine.
    for (const proyecto of config.projects) {
      const salida = execFileSync("node", ["scripts/qa/crear-sesion.cjs", proyecto.name], {
        encoding: "utf8",
        cwd: path.join(__dirname, ".."),
      });

      // El cargador de .env escribe una línea informativa antes del JSON.
      const credenciales = JSON.parse(salida.slice(salida.indexOf("{")));
      fs.writeFileSync(datosSesion(proyecto.name), JSON.stringify(credenciales));

      const contexto = await navegador.newContext();
      const pagina = await contexto.newPage();

      await pagina.goto(`${baseURL}/login`);
      await pagina.locator('input[type="email"]').fill(credenciales.email);
      await pagina.locator('input[type="password"]').fill(credenciales.password);
      await pagina.getByRole("button", { name: /iniciar sesión/i }).click();

      await pagina.waitForURL(/\/(dashboard|onboarding)/, { timeout: 30_000 });

      if (pagina.url().includes("/onboarding")) {
        throw new Error(
          `[${proyecto.name}] El usuario de prueba cayó en /onboarding: ` +
            "`crearUsuarioConEspacioListo` dejó el espacio sin marcar como completado.",
        );
      }

      await contexto.storageState({ path: estadoSesion(proyecto.name) });
      await contexto.close();
    }
  } finally {
    await navegador.close();
  }
}

export default globalSetup;
