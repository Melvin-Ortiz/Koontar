import { describe, expect, it } from 'vitest';

import {
  miParte,
  partesIguales,
  validarMeDeben,
  cuandoPaga,
  fraseMeDeben,
  nombrarGente,
} from './logica';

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

describe('cuándo te pagan', () => {
  it('fin de mes, el último día, ya es el que viene', () => {
    expect(cuandoPaga('mes', '2027-01-10')).toBe('2027-01-31');
    expect(cuandoPaga('mes', '2027-01-31')).toBe('2027-02-28');
    expect(cuandoPaga('semana', '2026-12-28')).toBe('2027-01-04');
    expect(cuandoPaga('sin', '2027-01-10')).toBeNull();
  });
});

describe('la frase del pie', () => {
  const x = {
    dividir: true,
    total: 'RD$ 3,000.00',
    otros: 'RD$ 2,000.00',
    personas: ['Rosa', 'Pedro'],
    cuenta: 'Efectivo',
  };
  it('dice quién te debe y cuánto', () => {
    expect(fraseMeDeben(x)).toEqual({
      titular: 'Rosa y Pedro te deben RD$ 2,000.00',
      detalle: 'Total RD$ 3,000.00 · Pagaste con Efectivo',
    });
    expect(fraseMeDeben({ ...x, dividir: false, personas: ['Rosa'], cuenta: null })).toEqual({
      titular: 'Rosa te debe RD$ 3,000.00',
      detalle: 'No sale de ninguna cuenta',
    });
  });
  it('si falta algo, dice qué', () => {
    expect(fraseMeDeben({ ...x, total: null }).titular).toBe('Escribe el total');
    expect(fraseMeDeben({ ...x, personas: [] }).titular).toBe('Elige quiénes estaban');
    expect(fraseMeDeben({ ...x, otros: null }).titular).toBe('Revisa cuánto le toca a cada uno');
  });
  it('con mucha gente, la frase sigue cabiendo', () => {
    expect(nombrarGente(['Rosa', 'Pedro', 'Luis', 'Ana'])).toBe('Rosa y 3 más');
  });
});
