import { describe, expect, it } from 'vitest';

import { decimalesATexto } from './decimales';

describe('decimalesATexto', () => {
  it('pasa a texto los decimales y deja los enteros', () => {
    expect(
      JSON.parse(decimalesATexto('{"saldo":500.00,"dia":15,"tasa":-1.5e2,"x":[0.1,2]}')),
    ).toEqual({ saldo: '500.00', dia: 15, tasa: '-1.5e2', x: ['0.1', 2] });
  });
  it('no toca números dentro de cadenas', () => {
    const j = '{"nota":"pagué 1.50 \\"ok\\" 3.2","v":null,"b":true}';
    expect(JSON.parse(decimalesATexto(j))).toEqual({
      nota: 'pagué 1.50 "ok" 3.2',
      v: null,
      b: true,
    });
  });
  it('acepta un número suelto', () => {
    expect(decimalesATexto('12.30')).toBe('"12.30"');
    expect(decimalesATexto('7')).toBe('7');
  });
});
