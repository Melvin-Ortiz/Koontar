import { expect, it } from 'vitest';

import { estaBien } from './salud';

const d = (clave: 'credito' | 'ahorro', puntos: number, maximo: number) => ({
  clave,
  nombre: '',
  puntos,
  maximo,
  frase: '',
});

it('usar más del 30 % de las tarjetas no se marca como bien', () => {
  expect(estaBien(d('credito', 8, 10))).toBe(false);
  expect(estaBien(d('credito', 10, 10))).toBe(true);
  expect(estaBien(d('ahorro', 24, 30))).toBe(true);
});
