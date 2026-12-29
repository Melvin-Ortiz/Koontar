import { describe, expect, it } from 'vitest';

import { esperaTras, falloDePin, INTENTOS_MAXIMOS, tocaBloquear } from './logica';

describe('el PIN', () => {
  it('pide de 6 a 8 números', () => {
    for (const p of ['', '12a456', '48271', '482715930'])
      expect(falloDePin(p)).toContain('números');
  });
  it('no deja los que se adivinan', () => {
    for (const p of ['000000', '123456', '87654321', '121212', '135135', '48214821'])
      expect(falloDePin(p), p).toContain('fácil');
  });
  it('acepta los demás', () => {
    for (const p of ['482715', '1990258', '70413826', '112358'])
      expect(falloDePin(p), p).toBeNull();
  });
});

describe('los intentos', () => {
  it('deja cuatro fallos sin espera y después cada vez espera más', () => {
    expect([1, 4, 5, 6, 7, 8, INTENTOS_MAXIMOS].map(esperaTras)).toEqual([
      0, 0, 30, 60, 300, 900, 900,
    ]);
  });
});

describe('cuándo se bloquea', () => {
  const ahora = 1_800_000_000_000;
  it('siempre al abrir de nuevas o con el reloj movido hacia atrás', () => {
    expect(tocaBloquear(null, ahora, 15)).toBe(true);
    expect(tocaBloquear(ahora + 5000, ahora, 15)).toBe(true);
  });
  it('respeta el tiempo elegido', () => {
    expect(tocaBloquear(ahora - 59_000, ahora, 1)).toBe(false);
    expect(tocaBloquear(ahora - 60_000, ahora, 1)).toBe(true);
    expect(tocaBloquear(ahora, ahora, 0)).toBe(true);
  });
});
