import { describe, expect, it } from 'vitest';

import { cambiosEntre } from './cambios';

const g = (categoria_id: string, total: string, padre_id: string | null = null) => ({
  categoria_id,
  padre_id,
  tipo: 'gasto' as const,
  total,
});

describe('qué cambió de un mes a otro', () => {
  it('ordena por el tamaño del cambio, suba o baje, e incluye lo que ya no está', () => {
    const r = cambiosEntre(
      [g('luz', '100.00'), g('salidas', '900.00'), g('pizza', '100.00', 'salidas')],
      [g('luz', '100.00'), g('salidas', '400.00'), g('ropa', '2000.00')],
      5,
    );
    expect(r.map((x) => [x.id, x.cambio, x.sube])).toEqual([
      ['ropa', '2000.00', false],
      ['salidas', '600.00', true],
    ]);
  });
});
