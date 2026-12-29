import { describe, expect, it } from 'vitest';

import { desempacar, empacar } from './empacar';

describe('lo guardado vuelve igual', () => {
  it('conserva mapas, conjuntos y enteros grandes, también anidados', () => {
    const x = {
      tasas: new Map<string, unknown>([
        ['a', '58.40'],
        ['b', new Map([['c', 12345678901234567890n]])],
      ]),
      vistos: new Set(['x', 'y']),
      lista: [new Map([[1, null]]), { monto: '10.00', nada: null }],
    };
    expect(desempacar(empacar(x))).toEqual(x);
  });

  it('no toca lo que ya es JSON', () => {
    const x = { a: [1, 'dos', null, true], b: { c: '3.50' } };
    expect(empacar(x)).toBe(JSON.stringify(x));
  });
});
