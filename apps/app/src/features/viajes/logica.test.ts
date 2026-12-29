import { describe, expect, it } from 'vitest';

import type { Viaje } from '@/lib/tipos';

import { estadoViaje } from './logica';

const viaje: Viaje = {
  id: 'v',
  nombre: 'Nueva York',
  moneda: 'USD',
  presupuesto: '1000.00',
  desde: '2027-01-03',
  hasta: '2027-01-10',
  gastado: '400.00',
  gastado_base: '24400.00',
  gastado_hoy: '0',
  gastos: 5,
  sin_tasa: 0,
  categorias: [],
};

describe('cómo va un viaje', () => {
  it('antes de salir reparte entre todos los días', () => {
    const e = estadoViaje({ ...viaje, gastado: '0' }, '2027-01-01');
    expect(e).toMatchObject({ fase: 'antes', dias: 2, queda: '1000.00', porDia: '125.00' });
  });
  it('durante, lo que queda entre los días que quedan, contando hoy', () => {
    const e = estadoViaje(viaje, '2027-01-08');
    expect(e).toMatchObject({ fase: 'durante', dias: 3, queda: '600.00', porDia: '200.00' });
    expect(e.uso).toBeCloseTo(0.4);
  });
  it('si se pasó, no promete nada por día', () => {
    const e = estadoViaje({ ...viaje, gastado: '1200.00' }, '2027-01-10');
    expect(e).toMatchObject({ pasado: true, queda: '-200.00', porDia: null, uso: 1 });
  });
  it('sin presupuesto solo cuenta lo gastado, y al terminar no quedan días', () => {
    expect(estadoViaje({ ...viaje, presupuesto: null }, '2027-01-05').queda).toBeNull();
    expect(estadoViaje(viaje, '2027-01-11')).toMatchObject({
      fase: 'despues',
      dias: 0,
      porDia: null,
    });
  });
});
