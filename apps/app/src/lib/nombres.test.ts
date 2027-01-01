import { describe, expect, it } from 'vitest';

import { corto, iniciales, juntos, nombresCortos, palabraLarga } from './nombres';

describe('corto', () => {
  it('deja igual lo que cabe', () => {
    expect(corto('Banco Popular')).toBe('Banco Popular');
    expect(corto('  Fondo   de  emergencia ')).toBe('Fondo de emergencia');
  });
  it('corta en palabra entera y no deja un enlace colgando', () => {
    expect(corto('Ahorro para la casa de la playa')).toBe('Ahorro para la casa…');
    expect(corto('María Altagracia de los Santos Encarnación')).toBe('María Altagracia…');
  });
  it('parte una palabra que no cabe ni sola', () => {
    const x = corto('Otorrinolaringologosdesoxirribonucleico', 20);
    expect(x).toBe('Otorrinolaringologo…');
    expect(x).toHaveLength(20);
  });
  it('no parte un emoji', () => {
    expect(corto('👨‍👩‍👧‍👦'.repeat(6), 4)).toBe('👨‍👩‍👧‍👦'.repeat(3) + '…');
  });
});

describe('nombresCortos', () => {
  it('usa nombre e inicial solo si no cabe', () => {
    expect(nombresCortos(['Luis Peña', 'María Altagracia de los Santos'])).toEqual([
      'Luis Peña',
      'María A.',
    ]);
  });
  it('se salta los enlaces', () => {
    expect(nombresCortos(['Juan de la Cruz Martínez'])).toEqual(['Juan C.']);
  });
  it('dos que quedan iguales suman otra inicial', () => {
    expect(nombresCortos(['María Altagracia Rosario', 'María Antonia Jiménez'])).toEqual([
      'María A. R.',
      'María A. J.',
    ]);
  });
  it('una sola palabra enorme termina en puntos', () => {
    expect(nombresCortos(['Otorrinolaringologosdesoxi'])).toEqual(['Otorrinolar…']);
  });
  it('aguanta un nombre vacío', () => {
    expect(nombresCortos([''])).toEqual(['']);
  });
});

describe('iniciales', () => {
  it('salta los enlaces y los signos', () => {
    expect(iniciales('Juan de la Cruz')).toBe('JC');
    expect(iniciales('Pedro (el vecino)')).toBe('PV');
    expect(iniciales('ana')).toBe('A');
    expect(iniciales('   ')).toBe('K');
  });
});

describe('juntos y palabraLarga', () => {
  it('no separa el número de su signo', () => {
    expect(juntos('el 122 % de RD$ 1,300')).toBe('el 122\u00A0% de RD$\u00A01,300');
  });
  it('reconoce una palabra enorme', () => {
    expect(palabraLarga('Otorrinolaringologosdesoxi 2')).toBe(true);
    expect(palabraLarga('Responsabilidades compartidas')).toBe(false);
  });
});
