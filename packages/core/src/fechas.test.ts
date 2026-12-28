import { describe, expect, it } from 'vitest';
import {
  corta,
  diaDelMes,
  diasEntre,
  hoyEn,
  plazo,
  relativa,
  sumarMeses,
  sumarPeriodo,
} from './fechas';

describe('fechas', () => {
  it('quincenal igual que en SQL', () => {
    expect(sumarPeriodo('2027-01-10', 'quincenal')).toBe('2027-01-15');
    expect(sumarPeriodo('2027-01-15', 'quincenal')).toBe('2027-01-30');
    expect(sumarPeriodo('2027-02-15', 'quincenal')).toBe('2027-02-28');
    expect(sumarPeriodo('2027-01-30', 'quincenal')).toBe('2027-02-15');
    expect(sumarPeriodo('2027-01-30', 'quincenal', 3)).toBe('2027-03-15');
  });
  it('meses recortan al fin de mes', () => {
    expect(sumarMeses('2027-01-31', 1)).toBe('2027-02-28');
    expect(sumarMeses('2027-12-15', 1)).toBe('2028-01-15');
    expect(diaDelMes('2027-04-10', 31)).toBe('2027-04-30');
  });
  it('hoy en la zona del espacio, no en UTC', () => {
    // 31 dic 2026 a las 23:30 en RD ya es 1 ene en UTC.
    expect(hoyEn('America/Santo_Domingo', new Date('2027-01-01T03:30:00Z'))).toBe('2026-12-31');
  });
  it('textos', () => {
    expect(diasEntre('2027-01-01', '2027-01-31')).toBe(30);
    expect(relativa('2027-01-14', '2027-01-15')).toBe('Ayer');
    expect(corta('2027-03-05', '2027-01-01')).toBe('5 mar');
    expect(corta('2026-03-05', '2027-01-01')).toBe('5 mar 2026');
    expect(plazo('2027-01-18', '2027-01-15')).toBe('en 3 días');
  });
});
