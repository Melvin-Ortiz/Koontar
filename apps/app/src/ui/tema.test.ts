import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { claro, oscuro } from '@koontar/tokens';
import { describe, expect, it } from 'vitest';

const app = join(__dirname, '../..');
const leer = (ruta: string) => readFileSync(join(app, ruta), 'utf8');

// Hay colores que se escriben fuera de los tokens porque se pintan antes de que cargue la app.
describe('los colores de arranque son los del tema', () => {
  it('tema.js pinta el fondo de cada tema', () => {
    const js = leer('public/tema.js');
    expect(js).toContain(`claro = '${claro.fondo}'`);
    expect(js).toContain(`oscuro = '${oscuro.fondo}'`);
  });
  it('la página, el manifiesto y la pantalla de arranque también', () => {
    expect(leer('public/index.html')).toContain(`name="theme-color" content="${claro.fondo}"`);
    expect(JSON.parse(leer('public/manifest.webmanifest')).background_color).toBe(claro.fondo);
    const config = leer('app.config.ts');
    expect(config).toContain(`backgroundColor: '${claro.fondo}'`);
    expect(config).toContain(`backgroundColor: '${oscuro.fondo}'`);
  });
});
