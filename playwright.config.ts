import { defineConfig, devices } from "@playwright/test";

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
  reporter: process.env.CI ? "line" : [["list"], ["html", { open: "never" }]],

  timeout: 45_000,
  expect: { timeout: 10_000 },

  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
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
    {
      name: "movil-320",
      use: { ...devices["Desktop Chrome"], viewport: { width: 320, height: 640 } },
    },
    {
      name: "movil-375",
      use: { ...devices["iPhone SE"], viewport: { width: 375, height: 667 } },
    },
    {
      name: "tablet-768",
      use: { ...devices["iPad Mini"], viewport: { width: 768, height: 1024 } },
    },
    {
      name: "escritorio-1280",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
  ],

  webServer: {
    command: "npm start",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
