import { describe, expect, it } from 'vitest';

import { miParte, partesIguales, validarMeDeben } from './logica';

const gente = (...m: string[]) => m.map((monto, i) => ({ nombre: `P${i}`, monto }));

describe('dividir una cuenta', () => {
  it('los centavos que sobran los pone quien paga', () => {
    expect(partesIguales('100.00', 2)).toEqual({ mia: '33.34', cada: '33.33' });
    expect(partesIguales('3000', 2)).toEqual({ mia: '1000.00', cada: '1000.00' });
  });

  it('con montos distintos, lo que queda es lo mío', () => {
    expect(miParte('1000.00', gente('300', '250.50'))).toBe('449.50');
    expect(miParte('1000.00', gente('1000'))).toBe('0.00');
    expect(miParte('1000.00', gente('1000.01'))).toBeNull();
  });

  it('avisa lo que falta', () => {
    const f = {
      total: '900',
      personas: gente('', ''),
      iguales: true,
      dividir: true,
      cuentaId: 'c',
    };
    expect(validarMeDeben(f)).toEqual({});
    expect(validarMeDeben({ ...f, total: '' }).monto).toBeDefined();
    expect(validarMeDeben({ ...f, personas: [] }).personas).toBeDefined();
    expect(validarMeDeben({ ...f, cuentaId: null }).cuenta).toBeDefined();
    expect(validarMeDeben({ ...f, iguales: false }).partes).toMatch(/cada persona/);
    expect(validarMeDeben({ ...f, iguales: false, personas: gente('901') }).partes).toMatch(/más/);
    expect(validarMeDeben({ ...f, total: '0.02', personas: gente('', '') }).partes).toBeDefined();
    expect(validarMeDeben({ ...f, dividir: false, cuentaId: null })).toEqual({});
  });
});
