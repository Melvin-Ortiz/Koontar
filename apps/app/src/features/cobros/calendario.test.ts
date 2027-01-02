import { describe, expect, it } from 'vitest';

import { pagosDelMes, sumaDe, type PagoRepetido } from './calendario';

const p = (x: Partial<PagoRepetido>): PagoRepetido => ({
  id: 'a',
  nombre: 'Luz',
  monto: '100.00',
  entra: false,
  frecuencia: 'mensual',
  proxima: '2027-01-31',
  ...x,
});

describe('pagos del mes', () => {
  it('un 31 cae el 28 en febrero y vuelve al 31', () => {
    const luz = p({ dia: 31 });
    expect(pagosDelMes([luz], '2027-02-01').map((x) => x.fecha)).toEqual(['2027-02-28']);
    expect(pagosDelMes([luz], '2027-03-15').map((x) => x.fecha)).toEqual(['2027-03-31']);
  });
  it('no inventa los de antes de la próxima ni los de después del final', () => {
    expect(pagosDelMes([p({})], '2026-12-01')).toEqual([]);
    expect(pagosDelMes([p({ hasta: '2027-02-10' })], '2027-03-01')).toEqual([]);
  });
  it('los de cada semana salen todas las veces, en orden con los demás', () => {
    const x = pagosDelMes(
      [p({ proxima: '2027-01-20' }), p({ id: 'b', frecuencia: 'semanal', proxima: '2027-01-02' })],
      '2027-01-01',
    );
    expect(x.map((y) => y.fecha.slice(8))).toEqual(['02', '09', '16', '20', '23', '30']);
    expect(sumaDe(x, false)).toBe('600.00');
    expect(sumaDe(x, true)).toBe('0.00');
  });
  it('sin tasa no suma', () => {
    expect(sumaDe(pagosDelMes([p({ monto: null })], '2027-01-01'), false)).toBe('0.00');
  });
});
