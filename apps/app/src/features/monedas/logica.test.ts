import { describe, expect, it } from 'vitest';

import { porMoneda, redondosPara, tasaLegible, totalEn } from './logica';

const tasas: Record<string, string> = { DOP: '1', USD: '61.05', EUR: '70.12', COP: '0.0153' };
const tasaDe = (m: string) => tasas[m] ?? null;

describe('tus monedas', () => {
  const lista = porMoneda(
    [
      { tipo: 'banco', moneda: 'USD', valor: '300.00' },
      { tipo: 'efectivo', moneda: 'DOP', valor: '2500.00' },
      { tipo: 'ahorro', moneda: 'USD', valor: '100.50' },
      { tipo: 'tarjeta', moneda: 'USD', valor: '-900.00' },
      { tipo: 'bien', moneda: 'DOP', valor: '1000000.00' },
      { tipo: 'por_cobrar', moneda: 'DOP', valor: '500.00' },
    ],
    'DOP',
  );

  it('junta por moneda solo el dinero, con la principal primero', () => {
    expect(lista).toEqual([
      { moneda: 'DOP', total: '2500.00', cuentas: 1 },
      { moneda: 'USD', total: '400.50', cuentas: 2 },
    ]);
  });

  it('suma todo en la moneda que se elija', () => {
    expect(totalEn(lista, 'DOP', tasaDe)).toEqual({ total: '26950.53', sinTasa: [] });
    expect(totalEn(lista, 'USD', tasaDe).total).toBe('441.45');
  });

  it('dice qué moneda no entró por no tener tasa', () => {
    const conPesos = [...lista, { moneda: 'MXN', total: '100.00', cuentas: 1 }];
    expect(totalEn(conPesos, 'DOP', tasaDe).sinTasa).toEqual(['MXN']);
    expect(totalEn(conPesos, 'MXN', tasaDe)).toEqual({ total: '100.00', sinTasa: ['DOP', 'USD'] });
  });

  it('la tasa se lee desde la moneda que vale más', () => {
    expect(tasaLegible('DOP', 'USD', tasaDe)).toEqual({ de: 'USD', a: 'DOP', monto: '61.05' });
    expect(tasaLegible('COP', 'USD', tasaDe)).toEqual({ de: 'USD', a: 'COP', monto: '3990.20' });
    expect(tasaLegible('USD', 'USD', tasaDe)).toBeNull();
    expect(tasaLegible('USD', 'MXN', tasaDe)).toBeNull();
  });
});

describe('montos redondos', () => {
  it('son los que se ven en una tienda de cada moneda', () => {
    expect(redondosPara('1')).toEqual(['10', '20', '50', '100', '200', '500']);
    expect(redondosPara('61.05')).toEqual(['100', '200', '500', '1000', '2000', '5000']);
    expect(redondosPara('0.5')[0]).toBe('10');
  });
});
