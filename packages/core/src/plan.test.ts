import { describe, expect, it } from 'vitest';
import { calendarioSan, estadoMeta, quienDebe, regalia, repartir, sueldoNeto } from './plan';

describe('metas', () => {
  it('en riesgo, a tiempo y completada', () => {
    const base = {
      objetivo: '12000',
      creada: '2027-01-01',
      fechaObjetivo: '2027-12-31',
      hoy: '2027-07-01',
    };
    expect(estadoMeta({ ...base, apartado: '1000' }).estado).toBe('en_riesgo');
    expect(estadoMeta({ ...base, apartado: '6000' }).estado).toBe('a_tiempo');
    expect(estadoMeta({ ...base, apartado: '9000' }).estado).toBe('adelantada');
    expect(estadoMeta({ ...base, apartado: '12000' }).estado).toBe('completada');
    expect(estadoMeta({ ...base, apartado: '6000' }).aportePorPeriodo).toBe('1000.00');
  });
});

describe('reparto', () => {
  it('no pierde centavos', () => {
    const r = repartir('35000.01');
    expect(r).toEqual({ fijos: '17500.01', flexibles: '10500.00', metas: '7000.00' });
  });
});

describe('SAN', () => {
  it('calendario y quién debe', () => {
    const rondas = calendarioSan('2027-01-15', 'quincenal', 4);
    expect(rondas.map((r) => r.fecha)).toEqual([
      '2027-01-15',
      '2027-01-30',
      '2027-02-15',
      '2027-02-28',
    ]);
    const debe = quienDebe(
      rondas,
      4,
      [
        { ronda: 1, turno: 1 },
        { ronda: 1, turno: 2 },
        { ronda: 1, turno: 3 },
        { ronda: 1, turno: 4 },
        { ronda: 2, turno: 1 },
      ],
      '2027-02-01',
    );
    expect(debe).toEqual([
      { turno: 2, rondas: [2] },
      { turno: 3, rondas: [2] },
      { turno: 4, rondas: [2] },
    ]);
  });
});

describe('RD', () => {
  const escala = [
    { desde: '0', hasta: '416220.00', fijo: '0', tasa: '0' },
    { desde: '416220.01', hasta: '624329.00', fijo: '0', tasa: '15' },
    { desde: '624329.01', hasta: '867123.00', fijo: '31216.00', tasa: '20' },
    { desde: '867123.01', hasta: null, fijo: '79776.00', tasa: '25' },
  ];
  it('regalía proporcional', () => {
    expect(regalia('30000')).toBe('30000.00');
    expect(regalia('30000', 6)).toBe('15000.00');
  });
  it('sueldo exento de ISR', () => {
    const r = sueldoNeto('30000', escala, 2.87, 3.04);
    expect(r).toEqual({
      bruto: '30000.00',
      afp: '861.00',
      sfs: '912.00',
      isr: '0.00',
      neto: '28227.00',
    });
  });
  it('sueldo con ISR del 15 %', () => {
    const r = sueldoNeto('50000', escala, 2.87, 3.04);
    // anual gravado = (50000 − 1435 − 1520) × 12 = 564,540; ISR = (564,540 − 416,220) × 15 % / 12
    expect(r.isr).toBe('1854.00');
  });
});
