import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",

    // Artefactos generados: no son código fuente y sus miles de avisos tapaban
    // por completo los problemas reales del proyecto.
    "public/sw.js", // lo compila Serwist en cada build
    "public/sw.js.map",
    "playwright-report/**",
    "test-results/**",
    "coverage/**",
  ]),

  {
    // Los scripts de `scripts/` corren con `node` directamente, fuera del
    // bundle de Next: son CommonJS a propósito y `require` es lo correcto ahí.
    files: ["scripts/**/*.cjs"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
]);

export default eslintConfig;
