import { describe, expect, it } from 'vitest';
import {
  costoDelMinimo,
  cuotaFija,
  planDeSalida,
  redito,
  repartoPago,
  tablaAmortizacion,
} from './deudas';
import { sumar } from './monto';

describe('préstamos', () => {
  it('cuota fija del sistema francés', () => {
    // 100,000 al 12 % anual en 12 meses: 8,884.88 (tabla estándar).
    expect(cuotaFija('100000', 12, 12)).toBe('8884.88');
    expect(cuotaFija('1200', 0, 12)).toBe('100.00');
  });
  it('la tabla salda el préstamo exacto', () => {
    const t = tablaAmortizacion('100000', 12, 12, '2027-01-15');
    expect(t).toHaveLength(12);
    expect(t[11]?.saldo).toBe('0.00');
    expect(sumar(t.map((f) => f.capital))).toBe('100000.00');
    expect(t[0]?.interes).toBe('1000.00');
    expect(t[1]?.fecha).toBe('2027-02-15');
  });
  it('reparto de un pago', () => {
    expect(repartoPago('-50000', 24, '3000')).toEqual({ interes: '1000.00', capital: '2000.00' });
  });
  it('rédito que no baja el capital', () => {
    expect(redito('20000', 10, '2000').capitalNoBaja).toBe(true);
    expect(redito('20000', 10, '3000')).toEqual({
      redito: '2000.00',
      abonoCapital: '1000.00',
      capitalNoBaja: false,
    });
  });
  it('pagar solo el mínimo cuesta caro', () => {
    const r = costoDelMinimo('50000', 60, 3, '500');
    expect(r.nunca).toBe(false);
    expect(r.meses).toBeGreaterThan(24);
    expect(Number(r.intereses)).toBeGreaterThan(20000);
  });
});

describe('plan de salida', () => {
  const deudas = [
    { id: 'tarjeta', nombre: 'Tarjeta', saldo: '30000', tasaAnual: 60, minimo: '1500' },
    { id: 'prestamo', nombre: 'Préstamo', saldo: '10000', tasaAnual: 18, minimo: '1000' },
  ];
  it('avalancha ataca la tasa más alta y paga menos interés', () => {
    const a = planDeSalida(deudas, 'avalancha', '2000', '2027-01-01');
    const b = planDeSalida(deudas, 'bola_de_nieve', '2000', '2027-01-01');
    expect(a.orden[0]).toBe('tarjeta');
    expect(b.orden[0]).toBe('prestamo');
    expect(Number(a.intereses)).toBeLessThanOrEqual(Number(b.intereses));
    expect(a.libreEn).not.toBeNull();
  });
  it('pagar más adelanta la fecha de libertad', () => {
    const base = planDeSalida(deudas, 'avalancha', '0', '2027-01-01');
    const mas = planDeSalida(deudas, 'avalancha', '3000', '2027-01-01');
    expect(mas.meses).toBeLessThan(base.meses);
  });
});
