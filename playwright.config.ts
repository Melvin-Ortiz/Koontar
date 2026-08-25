import { defineConfig, devices } from "@playwright/test";
import path from "node:path";

/**
 * Sesión de cada proyecto. `global-setup` crea una identidad y un espacio POR
 * proyecto y deja aquí su estado; declararlo en el propio proyecto evita que
 * cada spec tenga que acordarse de un `test.use({ storageState })`.
 */
const sesion = (proyecto: string) => path.join(__dirname, "e2e", ".auth", `${proyecto}.json`);

/**
 * Dónde vive la app durante la corrida.
 *
 * El puerto se DERIVA de `E2E_BASE_URL` en vez de fijarlo en dos sitios. Con el
 * 3000 cableado a mano y `reuseExistingServer: true`, si otra aplicación ya
 * ocupaba ese puerto la suite entera corría contra ELLA sin avisar: cientos de
 * fallos incomprensibles, o —peor— verdes que no significan nada. Pasó con otro
 * proyecto escuchando en el 3000.
 *
 * `global-setup` comprueba además que quien responde es Koontar (ver la
 * verificación de identidad allí); esto solo evita la colisión más común.
 */
const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const PUERTO = new URL(BASE_URL).port || "3000";

/**
 * Playwright cubre lo que Vitest no puede: que la interfaz real se vea y se
 * comporte bien en un navegador de verdad, a los anchos de pantalla reales.
 *
 * Corre contra el build de PRODUCCIÓN (`npm run build && npm start`), no contra
 * `next dev`, por dos razones: el service worker solo existe en producción
 * (está desactivado en dev a propósito), y los tamaños de bundle y el
 * prerender solo son representativos ahí.
 */
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,

  /**
   * El límite es la MEMORIA, no los núcleos.
   *
   * Por defecto Playwright usa `CPUs / 2` workers — en esta máquina, 6. Cada
   * worker es un Chromium completo (~700 MB con las páginas de Koontar, que
   * montan Recharts), así que seis se comían los 8 GB y el sistema empezaba a
   * paginar. El síntoma no era un error de memoria sino una lluvia de
   * "waiting for element to be visible, enabled and stable" y timeouts de 2-3
   * minutos en tests que pasan de sobra en solitario: con la máquina saturada,
   * dos fotogramas consecutivos nunca coinciden y Playwright no da nunca por
   * estable al elemento.
   *
   * Se perdieron un par de corridas persiguiendo un fallo de producto que no
   * existía. Tres workers dejan margen para el servidor de Next y el sistema.
   *
   * `E2E_WORKERS` permite subirlo en una máquina con más RAM.
   */
  workers: process.env.E2E_WORKERS
    ? Number(process.env.E2E_WORKERS)
    : process.env.CI
      ? undefined
      : 3,
  reporter: process.env.CI ? "line" : [["list"], ["html", { open: "never" }]],

  timeout: 45_000,
  expect: { timeout: 10_000 },

  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "es-DO",
    timezoneId: "America/Santo_Domingo",
  },

  projects: [
    // Los cuatro anchos que importan. 320px es el suelo real (iPhone SE 1ª gen,
    // Android de entrada): si algo desborda, desborda aquí primero.
    //
    // Ojo: el perfil `iPhone SE` de Playwright son 320px, no 375. Los viewports
    // se fijan de forma explícita para que el nombre del proyecto no mienta
    // sobre el ancho que realmente se está probando.
    //
    // Cada proyecto lleva SU propia sesión: espacios distintos, aislados por la
    // RLS de `espacio_id`. Es lo que permite que los cuatro corran a la vez
    // pulsando botones que mutan datos sin pisarse.
    {
      name: "movil-320",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 320, height: 640 },
        storageState: sesion("movil-320"),
      },
    },
    {
      name: "movil-375",
      use: {
        ...devices["iPhone SE"],
        viewport: { width: 375, height: 667 },
        storageState: sesion("movil-375"),
      },
    },
    {
      name: "tablet-768",
      use: {
        ...devices["iPad Mini"],
        viewport: { width: 768, height: 1024 },
        storageState: sesion("tablet-768"),
      },
    },
    {
      name: "escritorio-1280",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
        storageState: sesion("escritorio-1280"),
      },
    },
  ],

  webServer: {
    command: `npm start -- --port ${PUERTO}`,
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
