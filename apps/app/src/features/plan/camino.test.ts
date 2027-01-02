import { describe, expect, it } from 'vitest';

import { caminoMeta, hitosMeta, mesesQueFaltan, pasoRedondo, rangoAporte } from './camino';

const hoy = '2026-12-30';
const aportes = [
  { fecha: '2026-10-05', monto: '20000.00' },
  { fecha: '2026-11-10', monto: '60000.00' },
  { fecha: '2026-11-20', monto: '-10000.00' },
  { fecha: '2026-12-19', monto: '26000.00' },
];
const base = { aportes, apartado: '96000.00', objetivo: '300000.00', alMes: '17000.00', hoy };

describe('meses que faltan', () => {
  it('redondea hacia arriba y no divide por cero', () => {
    expect(mesesQueFaltan('300000', '96000', '17000')).toBe(12);
    expect(mesesQueFaltan('300000', '96000', '17001')).toBe(12);
    expect(mesesQueFaltan('300000', '96000', '16999')).toBe(13);
    expect(mesesQueFaltan('100', '100', '0')).toBe(0);
    expect(mesesQueFaltan('100', '0', '0')).toBeNull();
    expect(mesesQueFaltan('9999999', '0', '1')).toBeNull();
  });
});

describe('camino', () => {
  it('pasa por lo que se llevaba, hoy y lo que viene', () => {
    const c = caminoMeta({ ...base, barras: 16 });
    expect(c.slice(0, 3)).toEqual([
      { fecha: '2026-10-31', monto: '20000.00', cuando: 'llevabas' },
      { fecha: '2026-11-30', monto: '70000.00', cuando: 'llevabas' },
      { fecha: hoy, monto: '96000.00', cuando: 'hoy' },
    ]);
    expect(c).toHaveLength(15);
    expect(c.at(-1)).toEqual({ fecha: '2027-12-30', monto: '300000.00', cuando: 'viene' });
  });
  it('si no cabe junta meses, y siempre termina en la meta', () => {
    const c = caminoMeta({ ...base, alMes: '2000.00', barras: 12 });
    expect(c.length).toBeLessThanOrEqual(12);
    expect(c.at(-1)!.monto).toBe('300000.00');
    expect(c.at(-1)!.fecha).toBe('2035-06-30');
  });
  it('lograda o sin nada que apartar, no inventa futuro', () => {
    expect(caminoMeta({ ...base, apartado: '300000', aportes: [] })).toHaveLength(1);
    expect(caminoMeta({ ...base, alMes: '0' }).at(-1)!.cuando).toBe('hoy');
  });
});

describe('hitos', () => {
  it('dice cuándo se cruzó cada uno, la última vez', () => {
    const h = hitosMeta(base);
    expect(h.map((x) => x.logrado)).toEqual([true, false, false, false]);
    expect(h[0]).toMatchObject({ monto: '75000.00', fecha: '2026-12-19' });
    expect(h[1]).toMatchObject({ monto: '150000.00', fecha: '2027-04-30' });
    expect(h[3]).toMatchObject({ monto: '300000.00', fecha: '2027-12-30' });
  });
  it('con aportes que no se leyeron no se inventa el día', () => {
    const h = hitosMeta({ ...base, aportes: [{ fecha: '2026-12-01', monto: '1000.00' }] });
    expect(h[0]).toMatchObject({ logrado: true, fecha: null });
  });
});

describe('cuánto mover', () => {
  it('va de pasos redondos', () => {
    expect(pasoRedondo('17000')).toBe(500);
    expect(pasoRedondo('2000')).toBe(50);
    expect(pasoRedondo('30')).toBe(1);
    expect(pasoRedondo('250000')).toBe(10000);
  });
  it('el de partida siempre cabe y no se pasa de lo que falta', () => {
    expect(rangoAporte('204000', '17000')).toEqual({ min: 4000, max: 51000, paso: 500 });
    expect(rangoAporte('20000', '17000')).toEqual({ min: 4000, max: 20000, paso: 500 });
    expect(rangoAporte('10', '10').max).toBe(10);
  });
});
