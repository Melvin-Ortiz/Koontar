import { describe, expect, it } from 'vitest';

import { ahoraNo, entrar, NUEVA, queOfrecer, type Memoria } from './logica';

const DIA = 86_400_000;
const T = 1_800_000_000_000;
const todo = { avisos: true, instalar: true };
const visitas = (n: number, desde = T, m: Memoria = NUEVA) =>
  Array.from({ length: n }).reduce<Memoria>((x, _, k) => entrar(x, desde + k * 3_600_000), m);

describe('qué ofrecer al entrar', () => {
  it('las notificaciones, desde la primera visita', () => {
    expect(queOfrecer(entrar(NUEVA, T), todo, T)).toBe('avisos');
  });
  it('salir un momento y volver es la misma visita', () => {
    expect(entrar(entrar(NUEVA, T), T + 60_000).visitas).toBe(1);
    expect(entrar(entrar(NUEVA, T), T + 3_600_000).visitas).toBe(2);
  });
  it('«Ahora no» espera un día, luego tres, luego siete, luego treinta', () => {
    let m = entrar(NUEVA, T);
    let ahora = T;
    for (const dias of [1, 3, 7, 30, 30]) {
      m = ahoraNo(m, 'avisos', ahora);
      m = entrar(m, ahora + dias * DIA - 1);
      expect(queOfrecer(m, { avisos: true, instalar: false }, ahora + dias * DIA - 1)).toBeNull();
      ahora += dias * DIA;
      expect(queOfrecer(m, { avisos: true, instalar: false }, ahora)).toBe('avisos');
    }
  });
  it('nunca dos hojas en la misma visita', () => {
    const m = ahoraNo(visitas(4), 'avisos', T);
    expect(queOfrecer(m, todo, T)).toBeNull();
    expect(queOfrecer(entrar(m, T + 6 * 3_600_000), todo, T + 6 * 3_600_000)).toBe('instalar');
  });
  it('instalar, desde la tercera visita', () => {
    const solo = { avisos: false, instalar: true };
    expect(queOfrecer(visitas(2), solo, T)).toBeNull();
    expect(queOfrecer(visitas(3), solo, T)).toBe('instalar');
  });
  it('nada si ya están encendidas y ya está instalada', () => {
    expect(queOfrecer(visitas(9), { avisos: false, instalar: false }, T)).toBeNull();
  });
});
