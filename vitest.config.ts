import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    // Vitest y Playwright comparten la extensión `.spec.ts`. Sin esta
    // exclusión, Vitest intenta ejecutar los tests de navegador y falla con
    // "Playwright Test did not expect test.describe() to be called here".
    // Las dos suites son independientes: `npm test` (lógica) y
    // `npm run test:e2e` (navegador).
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    exclude: ["node_modules", ".next", "e2e"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
