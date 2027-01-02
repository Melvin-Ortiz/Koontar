import { describe, expect, it } from 'vitest';

import { pagoHoras, valorHora } from './horas';

describe('horas extra', () => {
  it('la hora sale del sueldo entre 23.83 días y 8 horas', () => {
    expect(valorHora('19064.00')).toBe('100.00');
    expect(valorHora('85000.00')).toBe('445.87');
  });
  it('paga 35 % más, el doble, o solo el recargo de noche', () => {
    expect(pagoHoras('19064.00', { extra: 10, doble: 0, noche: 0 })).toBe('1350.00');
    expect(pagoHoras('19064.00', { extra: 0, doble: 8, noche: 0 })).toBe('1600.00');
    expect(pagoHoras('19064.00', { extra: 1, doble: 1, noche: 10 })).toBe('485.00');
  });
});
