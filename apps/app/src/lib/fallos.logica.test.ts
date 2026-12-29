import { describe, expect, it } from 'vitest';

import { limpiarFallo, pantallaSinDatos } from './fallos.logica';

describe('lo que se cuenta de un fallo', () => {
  it('no lleva nombres, correos, cifras ni identificadores', () => {
    const e = new Error(
      `No pude leer "Colmado Don Pedro" de ana@correo.com por RD$ 1,250.75 en 9419727a-f1f2-434c-abe6-f97a7c40330d`,
    );
    expect(limpiarFallo(e)).toBe('Error: No pude leer … de … por RD$ 0 en …');
  });
  it('conserva lo que sirve para arreglarlo', () => {
    expect(limpiarFallo(new TypeError('h.data.get is not a function'))).toBe(
      'TypeError: h.data.get is not a function',
    );
    expect(limpiarFallo('texto suelto')).toBe('texto suelto');
    expect(limpiarFallo(null)).toBe('');
  });
  it('dice la pantalla, no cuál', () => {
    expect(pantallaSinDatos('/cuenta/9419727a-f1f2-434c-abe6-f97a7c40330d')).toBe('/cuenta/…');
  });
});
