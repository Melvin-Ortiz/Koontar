import { describe, expect, it } from 'vitest';

import { elegirRespiro, type Pieza } from './respiro';

const fila = (arriba: number, alto: number, antes: number, peso = 3): Pieza => ({
  arriba,
  abajo: arriba + alto,
  antes,
  peso,
});
const base = { borde: 700, actual: 0 };

describe('elegirRespiro', () => {
  it('si nada queda partido, deja el espacio de siempre', () => {
    expect(elegirRespiro({ ...base, piezas: [fila(600, 60, 3), fila(720, 60, 4)] })).toBe(0);
  });
  it('junta un poco para que lo que faltaba por ver quepa entero', () => {
    const g = elegirRespiro({ ...base, piezas: [fila(655, 60, 3)] });
    expect(715 + 3 * g).toBeLessThanOrEqual(702);
    expect(g).toBeLessThan(0);
  });
  it('separa un poco para que lo que apenas asoma quede debajo', () => {
    const g = elegirRespiro({ ...base, piezas: [fila(100, 40, 1), fila(690, 90, 4)] });
    expect(690 + 4 * g).toBeGreaterThanOrEqual(698);
    expect(g).toBeGreaterThan(0);
  });
  it('cuando algo se parte de todos modos, parte lo que menos molesta', () => {
    const texto = fila(690, 24, 2);
    const g = elegirRespiro({ ...base, piezas: [texto, fila(500, 400, 1, 1)] });
    const d = 2 * g;
    expect(texto.arriba + d >= 698 || texto.abajo + d <= 702).toBe(true);
  });
  it('da lo mismo con el espacio ya cambiado: no salta de uno a otro', () => {
    const piezas = [fila(100, 40, 1), fila(690, 90, 4)];
    const g = elegirRespiro({ ...base, piezas });
    const movidas = piezas.map((p) => ({
      ...p,
      arriba: p.arriba + p.antes * g,
      abajo: p.abajo + p.antes * g,
    }));
    expect(elegirRespiro({ ...base, actual: g, piezas: movidas })).toBe(g);
  });
});
