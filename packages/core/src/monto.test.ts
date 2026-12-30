import { describe, expect, it } from 'vitest';
import {
  aCentavos,
  comparar,
  deCentavos,
  formatear,
  acortarMonto,
  formatearCompacto,
  leerEntrada,
  multiplicar,
  proporcion,
  restar,
  sumar,
  convertir,
} from './monto';

describe('monto', () => {
  it('convierte sin floats', () => {
    expect(aCentavos('1250.50')).toBe(125050n);
    expect(aCentavos('-0.1')).toBe(-10n);
    expect(aCentavos('10.500')).toBe(1050n);
    expect(() => aCentavos('1.234')).toThrow();
    expect(deCentavos(-5n)).toBe('-0.05');
    expect(deCentavos(0n)).toBe('0.00');
  });
  it('suma lo que los floats no saben sumar', () => {
    expect(sumar(['0.10', '0.20'])).toBe('0.30');
    expect(restar('1250.50', '0.51')).toBe('1249.99');
    expect(comparar('10', '9.99')).toBe(1);
  });
  it('multiplica por una tasa y redondea', () => {
    expect(multiplicar('10', '60.5')).toBe('605.00');
    expect(multiplicar('0.01', '0.5')).toBe('0.01');
    expect(multiplicar('-0.01', '0.5')).toBe('-0.01');
  });
  it('lee lo que la persona escribe', () => {
    expect(leerEntrada('RD$ 1,250.50')).toBe('1250.50');
    expect(leerEntrada('1250,5')).toBe('1250.50');
    expect(leerEntrada('1.250,50')).toBe('1250.50');
    expect(leerEntrada('1,250')).toBe('1250.00');
    expect(leerEntrada('abc')).toBeNull();
    expect(leerEntrada('')).toBeNull();
  });
  it('formatea agrupando texto', () => {
    expect(formatear('1234567.8', { simbolo: 'RD$' })).toBe('RD$ 1,234,567.80');
    expect(formatear('-320', { simbolo: 'RD$' })).toBe('-RD$ 320.00');
    expect(formatear('300', { simbolo: 'US$', signo: true })).toBe('+US$ 300.00');
    expect(formatear('999.50', { decimales: false })).toBe('1,000');
    expect(formatearCompacto('1234567')).toBe('1.2 M');
    expect(formatearCompacto('35000')).toBe('35 K');
    expect(formatearCompacto('183999')).toBe('184 K');
    expect(formatearCompacto('999999')).toBe('1 M');
    expect(formatearCompacto('-104890000')).toBe('-104.9 M');
    expect(formatearCompacto('3400000000')).toBe('3,400 M');
  });
  it('acorta un monto ya escrito, con su símbolo y su signo', () => {
    expect(acortarMonto('RD$\u00A01,234,567.00')).toBe('RD$\u00A01.2\u00A0M');
    expect(acortarMonto('-RD$\u00A0104,890,000')).toBe('-RD$\u00A0104.9\u00A0M');
    expect(acortarMonto('RD$\u00A085,000')).toBe('RD$\u00A085,000');
    expect(acortarMonto('RD$ 118,464,000 de RD$ 90,500')).toBe('RD$ 118.5\u00A0M de RD$ 90,500');
    expect(acortarMonto('RD$\u00A0••••')).toBe('RD$\u00A0••••');
  });
  it('proporción para barras', () => {
    expect(proporcion('25', '100')).toBe(0.25);
    expect(proporcion('5', '0')).toBe(0);
  });
});

describe('convertir', () => {
  it('cruza dos tasas sin pasar por float', () => {
    expect(convertir('100', '61.05', '1')).toBe('6105.00');
    expect(convertir('6105.00', '1', '61.05')).toBe('100.00');
    expect(convertir('100', '61.05', '70.12')).toBe('87.07');
    expect(convertir('-100', '61.05', '70.12')).toBe('-87.07');
    expect(convertir('999999999999.99', '60.95531234', '1')).toBe('60955312339999.39');
  });
  it('no acepta tasas en cero ni que no son números', () => {
    expect(() => convertir('1', '1', '0')).toThrow();
    expect(() => convertir('1', 'x', '1')).toThrow();
  });
});
