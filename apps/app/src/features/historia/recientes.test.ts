import { describe, expect, it, vi } from 'vitest';

import { deFila, dePendiente, hacerUltimos, primeroLoUltimo, type Uso } from './recientes';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/lib/cola', () => ({ usePendientes: () => [] }));
vi.mock('@/lib/espacio', () => ({ useEspacio: () => ({ espacio: { id: 'e' } }) }));
vi.mock('@/lib/lectura', () => ({ useQuery: () => ({}) }));

const uso = (cuando: string, x: Partial<Uso>): Uso => ({
  cuando,
  sale: null,
  entra: null,
  categorias: [],
  etiquetas: [],
  moneda: null,
  ...x,
});
const orden = (ids: string[], usos: Uso[], papel?: 'sale' | 'entra') =>
  primeroLoUltimo(ids, hacerUltimos(usos), (x) => x, papel);

describe('lo último usado va primero', () => {
  it('ordena por la última vez, no por cuántas', () => {
    const usos = [
      uso('2027-01-03', { categorias: ['luz'] }),
      uso('2027-01-02', { categorias: ['cafe'] }),
      uso('2027-01-01', { categorias: ['cafe'] }),
      uso('2026-12-01', { categorias: ['super'] }),
    ];
    expect(orden(['super', 'cafe', 'bar', 'luz'], usos)).toEqual(['luz', 'cafe', 'super', 'bar']);
  });
  it('lo que nunca se ha usado queda detrás, en su orden de siempre', () => {
    expect(orden(['a', 'b', 'c', 'd'], [uso('2027-01-01', { categorias: ['c'] })])).toEqual([
      'c',
      'a',
      'b',
      'd',
    ]);
    expect(orden(['a', 'b', 'c'], [])).toEqual(['a', 'b', 'c']);
  });
  it('las partes de un gasto dividido cuentan todas', () => {
    const u = [uso('2027-01-01', { categorias: ['c', 'b'] })];
    expect(orden(['a', 'b', 'c'], u)).toEqual(['b', 'c', 'a']);
  });
  it('una cuenta que recibe no se adelanta donde se elige de cuál sale', () => {
    const usos = [
      uso('2027-01-03', { sale: 'nomina', entra: 'ahorro' }),
      uso('2027-01-02', { sale: 'visa' }),
    ];
    const ids = ['efectivo', 'ahorro', 'visa', 'nomina'];
    expect(orden(ids, usos, 'sale')).toEqual(['nomina', 'visa', 'ahorro', 'efectivo']);
    expect(orden(ids, usos, 'entra')).toEqual(['ahorro', 'nomina', 'visa', 'efectivo']);
  });
});

describe('de dónde sale', () => {
  it('del servidor: el signo dice de dónde sale y a dónde llega', () => {
    const u = deFila({
      creado_en: '2027-01-01T18:00:00.123456+00:00',
      moneda_original: 'MXN',
      partidas: [
        { cuenta_id: 'b', importe: '500.00' },
        { cuenta_id: 'a', importe: '-500.00' },
      ],
      movimiento_categorias: [],
      movimiento_etiquetas: [{ etiqueta_id: 't' }],
    });
    expect(u).toMatchObject({ sale: 'a', entra: 'b', etiquetas: ['t'], moneda: 'MXN' });
    expect(u.cuando).toBe('2027-01-01T18:00:00.123Z');
  });
  it('lo anotado sin internet ya cuenta', () => {
    const p = (cuerpo: Record<string, unknown>) =>
      dePendiente({
        solicitud_id: 's',
        espacio_id: 'e',
        creado: '2027-01-01T18:00:00.000Z',
        cuerpo,
      });
    expect(
      p({
        tipo: 'gasto',
        cuenta_id: 'a',
        divisiones: [{ categoria_id: 'x' }, { categoria_id: 'y' }],
      }),
    ).toMatchObject({ sale: 'a', entra: null, categorias: ['x', 'y'] });
    expect(p({ tipo: 'ingreso', cuenta_id: 'a', categoria_id: 'z' })).toMatchObject({
      sale: null,
      entra: 'a',
      categorias: ['z'],
    });
  });
});
