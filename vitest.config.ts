import { defineConfig } from 'vitest/config';

// Pruebas de lógica pura (núcleo, tokens y lógica de la app sin interfaz).
export default defineConfig({
  resolve: { alias: { '@': new URL('./apps/app/src', import.meta.url).pathname } },
  test: {
    include: [
      'packages/*/src/**/*.test.ts',
      'apps/app/src/**/*.test.ts',
      'supabase/functions/**/*.test.ts',
      'api/**/*.test.mjs',
      'cloudflare/**/*.test.mjs',
    ],
    environment: 'node',
  },
});
