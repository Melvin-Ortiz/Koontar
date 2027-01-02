import { describe, expect, it } from 'vitest';

import { cortes, enPartes, paginaDe, porPaginaDe } from './paginas';

describe('enPartes', () => {
  it('parte una lista y deja lo que sobra en la última', () => {
    expect(enPartes([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(enPartes([], 3)).toEqual([]);
  });
});

describe('cortes', () => {
  it('la última página siempre va llena', () => {
    expect(cortes(10, 4)).toEqual([
      [0, 4],
      [4, 8],
      [6, 10],
    ]);
  });
  it('lo que cabe entero es una sola página', () => {
    expect(cortes(3, 5, 2)).toEqual([[0, 3]]);
    expect(cortes(5, 5, 9)).toEqual([[0, 5]]);
    expect(cortes(0, 4)).toEqual([]);
  });
  it('el ancla empieza una página, y ninguna se repite', () => {
    expect(cortes(10, 6, 3)).toEqual([
      [0, 6],
      [3, 9],
      [4, 10],
    ]);
    expect(cortes(10, 6, 9)).toEqual([
      [0, 6],
      [3, 9],
      [4, 10],
    ]);
    expect(cortes(8, 4, 7)).toEqual([
      [0, 4],
      [3, 7],
      [4, 8],
    ]);
  });
  it('si faltan por llegar, la última no se corre', () => {
    expect(cortes(10, 4, 0, true)).toEqual([
      [0, 4],
      [4, 8],
      [8, 10],
    ]);
  });
  it('entre todas salen todos', () => {
    for (let total = 1; total < 30; total++)
      for (let ancla = 0; ancla < total; ancla++) {
        const c = cortes(total, 5, ancla);
        const vistos = new Set(
          c.flatMap(([a, b]) => Array.from({ length: b - a }, (_, k) => a + k)),
        );
        expect(vistos.size).toBe(total);
        const [a, b] = c[paginaDe(c, ancla)]!;
        expect(ancla >= a && ancla < b).toBe(true);
      }
  });
});

describe('paginaDe', () => {
  it('prefiere la página que empieza en él', () => {
    expect(paginaDe(cortes(10, 6, 3), 3)).toBe(1);
    expect(paginaDe(cortes(10, 6, 9), 9)).toBe(2);
    expect(paginaDe([], 3)).toBe(0);
  });
});

describe('porPaginaDe', () => {
  it('una lista que se pasa por uno o dos se ve entera', () => {
    expect(porPaginaDe(0)).toBe(1);
    expect(porPaginaDe(8)).toBe(8);
    expect(porPaginaDe(10)).toBe(10);
  });
  it('de ahí en adelante va por páginas', () => {
    expect(porPaginaDe(11)).toBe(8);
    expect(porPaginaDe(9, 6)).toBe(6);
  });
});
