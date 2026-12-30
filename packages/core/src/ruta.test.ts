import { describe, expect, it } from 'vitest';
import {
  extraParaPlazo,
  juntarDeudas,
  minimoTarjeta,
  planDeSalida,
  TASA_TARJETA_USUAL,
} from './deudas';
import { comparar, sumar } from './monto';
import { alcance, fechaConAporte, libreAlMes, proponerRecortes } from './ruta';

const HOY = '2027-01-10';
const deudas = [
  { id: 'visa', nombre: 'Visa', saldo: '60000.00', tasaAnual: 58, minimo: '4567.00' },
  { id: 'carro', nombre: 'Carro', saldo: '300000.00', tasaAnual: 14, minimo: '10000.00' },
];

describe('llegar a una fecha', () => {
  it('pide lo justo: con diez pesos menos ya no llega', () => {
    for (const [meses, estrategia] of [
      [6, 'avalancha'],
      [12, 'avalancha'],
      [18, 'bola_de_nieve'],
      [24, 'avalancha'],
    ] as const) {
      const extra = extraParaPlazo(deudas, estrategia, meses, HOY);
      expect(planDeSalida(deudas, estrategia, extra, HOY).meses).toBeLessThanOrEqual(meses);
      const menos = String(Number(extra) - 10);
      expect(planDeSalida(deudas, estrategia, menos, HOY).meses).toBeGreaterThan(meses);
    }
  });
  it('no pide nada si con lo de hoy ya llega', () =>
    expect(extraParaPlazo(deudas, 'avalancha', 60, HOY)).toBe('0.00'));
  it('en un mes pide todo lo que se debe', () => {
    const extra = extraParaPlazo(deudas, 'avalancha', 1, HOY);
    expect(planDeSalida(deudas, 'avalancha', extra, HOY).meses).toBe(1);
  });
  it('dice cuánto va a cada una el primer mes, y suma lo que se paga', () => {
    const r = planDeSalida(deudas, 'avalancha', '5000', HOY);
    expect(r.alMes).toBe('19567.00');
    expect(r.primerMes).toEqual([
      { id: 'visa', pago: '9567.00' },
      { id: 'carro', pago: '10000.00' },
    ]);
    expect(sumar(r.primerMes.map((x) => x.pago))).toBe(r.alMes);
  });
});

describe('pago mínimo de una tarjeta', () => {
  it('cubre los intereses y baja la deuda', () => {
    // 60,000 al 58 %: 2,900 de intereses y 1,666.67 de capital.
    expect(minimoTarjeta('60000', 58, 5)).toBe('4566.67');
    expect(minimoTarjeta('60000', 24, 5)).toBe('3000.00');
    expect(minimoTarjeta('4000', 0, 5, '500')).toBe('500.00');
    expect(minimoTarjeta('300', 58, 5, '500')).toBe('300.00');
  });
  it('la tasa de referencia es de tarjeta, no de préstamo', () =>
    expect(TASA_TARJETA_USUAL).toBeGreaterThan(40));
});

describe('juntar las deudas en un préstamo', () => {
  const actual = planDeSalida(deudas, 'avalancha', '0', HOY);
  it('solo entran las que cobran más, y se paga lo mismo al mes', () => {
    const r = juntarDeudas(
      deudas,
      actual,
      { tasaAnual: 20, meses: 24, gastos: '0' },
      'avalancha',
      HOY,
    )!;
    expect(r.entran).toEqual(['visa']);
    expect(r.plan.alMes).toBe(actual.alMes);
    expect(Number(r.ahorro)).toBeGreaterThan(0);
    expect(r.sube).toBe('0.00');
  });
  it('los gastos pueden comerse el ahorro, y lo dice', () => {
    const r = juntarDeudas(
      deudas,
      actual,
      { tasaAnual: 50, meses: 24, gastos: '15000' },
      'avalancha',
      HOY,
    )!;
    expect(r.ahorro.startsWith('-')).toBe(true);
  });
  it('con una tasa más alta que todas no hay nada que juntar', () =>
    expect(
      juntarDeudas(deudas, actual, { tasaAnual: 60, meses: 24, gastos: '0' }, 'avalancha', HOY),
    ).toBeNull());
});

describe('lo que queda libre al mes', () => {
  const mes = {
    ingreso: '80000',
    gasto: '50000',
    intereses: '3000',
    deudas: '14567',
    metas: '5000',
    sanes: '4000',
  };
  it('no cuenta dos veces los intereses', () => expect(libreAlMes(mes)).toBe('9433.00'));
  it('sale negativo si lo comprometido no cabe', () =>
    expect(libreAlMes({ ...mes, ingreso: '60000' })).toBe('-10567.00'));
});

describe('de dónde sacarlo', () => {
  const gastos = [
    { id: 'salidas', meses: ['9000', '5000', '10000'] },
    { id: 'super', meses: ['12000', '11500', '12500'] },
    { id: 'raro', meses: ['0', '0', '30000'] },
    { id: 'poco', meses: ['300', '250', '200'] },
  ];
  it('propone lo que ya se logró una vez, sin pasar del 30 %', () => {
    const r = proponerRecortes(gastos, '10000');
    // Salidas: 8,000 de media y 5,000 el mes más bajo; el tope del 30 % deja 5,600.
    expect(r.recortes).toEqual([
      { id: 'salidas', normal: '8000.00', limite: '5600.00', libera: '2400.00' },
      { id: 'super', normal: '12000.00', limite: '11500.00', libera: '500.00' },
    ]);
    expect(r.maximo).toBe('2900.00');
  });
  it('si ni con todo alcanza, no pide recortes que no se notan', () => {
    const r = proponerRecortes(gastos, '100000');
    expect(r.recortes.map((x) => x.id)).toEqual(['salidas']);
    expect(r.maximo).toBe('2900.00');
  });
  it('para en cuanto alcanza y no recorta de más', () => {
    const r = proponerRecortes(gastos, '1000');
    expect(r.recortes).toEqual([
      { id: 'salidas', normal: '8000.00', limite: '7000.00', libera: '1000.00' },
    ]);
  });
  it('un gasto de un solo mes no es una costumbre', () =>
    expect(proponerRecortes(gastos, '100000').recortes.map((x) => x.id)).not.toContain('raro'));
  it('con un solo mes cerrado es prudente', () =>
    expect(proponerRecortes([{ id: 'a', meses: ['10000'] }], '9999').recortes[0]?.limite).toBe(
      '8500.00',
    ));
});

describe('¿alcanza?', () => {
  const gastos = [{ id: 'salidas', meses: ['9000', '5000', '10000'] }];
  it('alcanza sin tocar nada', () => {
    const a = alcance('9000', '6000', gastos);
    expect(a).toMatchObject({ estado: 'sobra', queda: '3000.00', falta: '0.00', recortes: [] });
  });
  it('alcanza bajando un poco', () => {
    const a = alcance('4000', '6000', gastos);
    expect(a.estado).toBe('ajustando');
    expect(comparar(a.libera, a.falta)).toBeGreaterThanOrEqual(0);
  });
  it('no alcanza, y dice lo más que se puede poner', () => {
    expect(alcance('1000', '20000', gastos)).toMatchObject({ estado: 'no', maximo: '3400.00' });
    expect(alcance('-9000', '1000', gastos)).toMatchObject({ estado: 'no', maximo: '0.00' });
  });
  it('primero esperan las metas, y solo las que hagan falta', () => {
    const metas = [
      { id: 'viaje', libera: '5000' },
      { id: 'fondo', libera: '9000' },
    ];
    const a = alcance('1000', '5500', gastos, metas);
    expect(a.estado).toBe('ajustando');
    expect(a.pausas.map((x) => x.id)).toEqual(['viaje']);
    expect(a.recortes).toEqual([]);
    const b = alcance('1000', '16500', gastos, metas);
    expect(b.pausas).toHaveLength(2);
    expect(b.recortes.map((x) => x.id)).toEqual(['salidas']);
    expect(alcance('1000', '40000', gastos, metas).maximo).toBe('17400.00');
  });
  it('la fecha a la que sí se llega', () => {
    expect(fechaConAporte('10000', '3400', HOY)).toBe('2027-04-10');
    expect(fechaConAporte('10000', '0', HOY)).toBeNull();
  });
});
