import { defineConfig } from 'vitest/config';

// Pruebas de lógica pura (núcleo, tokens y lógica de la app sin interfaz).
export default defineConfig({
  test: {
    include: ['packages/*/src/**/*.test.ts', 'apps/app/src/**/*.test.ts'],
    environment: 'node',
  },
});
