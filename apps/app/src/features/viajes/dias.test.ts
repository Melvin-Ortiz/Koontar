import { describe, expect, it } from 'vitest';

import { gastoPorDiaDeViaje } from './dias';

const viaje = { desde: '2026-12-27', hasta: '2027-01-02', moneda: 'MXN' };
const doble = (x: string) => (Number(x) / 2).toFixed(2);

describe('día a día de un viaje', () => {
  it('un día por barra, también los que no se gastó', () => {
    const r = gastoPorDiaDeViaje(
      [
        {
          fecha: '2026-12-27',
          partidas: [{ importe_base: '-999' }],
          moneda_original: 'MXN',
          monto_original: '250.00',
        },
        { fecha: '2026-12-27', partidas: [{ importe_base: '-100.00' }] },
        { fecha: '2026-12-29', partidas: [{ importe_base: '-10.00' }] },
      ],
      viaje,
      '2026-12-30',
      doble,
    );
    expect(r).toEqual([
      { fecha: '2026-12-27', monto: '300.00' },
      { fecha: '2026-12-28', monto: '0.00' },
      { fecha: '2026-12-29', monto: '5.00' },
      { fecha: '2026-12-30', monto: '0.00' },
    ]);
  });
  it('antes de salir no hay días, y uno largo enseña los últimos', () => {
    expect(gastoPorDiaDeViaje([], viaje, '2026-12-01', doble)).toEqual([]);
    const largo = gastoPorDiaDeViaje(
      [],
      { ...viaje, hasta: '2027-06-01' },
      '2027-07-01',
      () => null,
    );
    expect(largo).toHaveLength(21);
    expect(largo.at(-1)!.fecha).toBe('2027-06-01');
  });
});
