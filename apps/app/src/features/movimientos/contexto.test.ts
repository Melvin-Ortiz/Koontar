import { describe, expect, it } from 'vitest';

import type { Hecho } from '../historia/datos';
import { contextoDe } from './contexto';

const h = (id: string, nombre: string, fecha: string, base: string, mas: Partial<Hecho> = {}) =>
  ({
    id,
    tipo: 'gasto',
    fecha,
    nombre,
    importe: base,
    base,
    cuentaId: 'c',
    otraCuentaId: null,
    categorias: [],
    recurrenteId: null,
    ...mas,
  }) as Hecho;

describe('contextoDe', () => {
  const lista = [
    h('1', 'Colmado', '2026-12-29', '-400.00'),
    h('2', 'colmado', '2026-12-10', '-200.00'),
    h('3', 'Colmado ', '2026-11-10', '-200.00'),
    h('4', 'Colmado', '2026-01-10', '-900.00'),
    h('5', 'Cine', '2026-12-10', '-900.00'),
  ];
  it('junta los del mismo nombre y compara con lo normal', () => {
    const c = contextoDe(lista, '1', '2026-12-31')!;
    expect(c.veces).toBe(3);
    expect(c.total).toBe('800.00');
    expect(c.promedio).toBe('266.66');
    expect(c.frente).toBe(2);
    expect(c.otros.map((x) => x.id)).toEqual(['2', '3']);
    expect(c.meses.at(-1)).toEqual({ mes: '2026-12-01', total: '600.00' });
    expect(c.meses[0]).toEqual({ mes: '2026-07-01', total: '0.00' });
  });
  it('no compara con uno solo, ni cuenta lo que no es gasto o ingreso', () => {
    expect(contextoDe(lista, '5', '2026-12-31')).toMatchObject({ veces: 1, frente: null });
    expect(
      contextoDe(
        [h('t', 'A Ahorro', '2026-12-01', '-5.00', { tipo: 'transferencia' })],
        't',
        '2026-12-31',
      ),
    ).toBeNull();
    expect(contextoDe(lista, 'otro', '2026-12-31')).toBeNull();
  });
});
