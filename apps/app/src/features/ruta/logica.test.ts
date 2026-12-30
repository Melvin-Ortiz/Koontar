import { describe, expect, it } from 'vitest';

import type { Meta, San } from '@/lib/tipos';

import type { Hecho } from '../historia/datos';
import {
  calcularPlan,
  gastosAjustables,
  interesesAlMes,
  mesesCerrados,
  mesesHasta,
  mesParaLimites,
  metasAlMes,
  plazosPosibles,
  sanesAlMes,
} from './logica';

const HOY = '2026-12-30';
let n = 0;
const g = (fecha: string, monto: string, categoria: string, x: Partial<Hecho> = {}): Hecho => ({
  id: `m${++n}`,
  tipo: 'gasto',
  fecha,
  nombre: 'Demo',
  importe: `-${monto}`,
  base: `-${monto}`,
  cuentaId: 'a',
  otraCuentaId: null,
  categorias: [{ id: categoria, base: monto }],
  recurrenteId: null,
  ...x,
});
const cat = (id: string, grupo: 'fijo' | 'flexible', icono = 'tag') => ({
  id,
  tipo: 'gasto' as const,
  grupo,
  icono,
  sistema: null,
});
const meta = (id: string, objetivo: string, fecha: string | null) =>
  ({
    id,
    objetivo,
    apartado: '0.00',
    fecha_objetivo: fecha,
    creado_en: '2026-12-01T00:00:00Z',
  }) as Meta;
const san = (x: Partial<San>) =>
  ({
    cuota: '5000.00',
    frecuencia: 'quincenal',
    fecha_inicio: '2026-12-15',
    participantes: 10,
    mi_turno: 3,
    terminado_en: null,
    ronda_extra: null,
    ...x,
  }) as San;

describe('plan de deudas con fecha', () => {
  const deudas = [
    { id: 'v', nombre: 'Visa', saldo: '60000.00', tasaAnual: 58, minimo: '4567.00' },
    { id: 'c', nombre: 'Carro', saldo: '300000.00', tasaAnual: 14, minimo: '10000.00' },
  ];
  it('la fecha se cuenta en meses del calendario', () => {
    expect(mesesHasta(HOY, '2027-11-05')).toBe(11);
    expect(mesesHasta(HOY, '2026-12-31')).toBe(0);
  });
  it('llega en el mes elegido', () => {
    const r = calcularPlan(
      deudas,
      { estrategia: 'avalancha', extra: null, fecha: '2027-12-01' },
      HOY,
    );
    expect(r.resultado.libreEn!.slice(0, 7) <= '2027-12').toBe(true);
    expect(Number(r.extra)).toBeGreaterThan(0);
  });
  it('una fecha que ya pasó pide pagarlo todo en el mes, no se rompe', () =>
    expect(
      calcularPlan(deudas, { estrategia: 'avalancha', extra: null, fecha: '2026-01-01' }, HOY)
        .resultado.meses,
    ).toBe(1));
  it('solo ofrece plazos que adelantan', () => {
    expect(plazosPosibles(35)).toEqual([6, 12, 18, 24]);
    expect(plazosPosibles(5)).toEqual([3]);
    expect(plazosPosibles(null)).toEqual([24, 36, 48, 60]);
  });
});

describe('el mes típico', () => {
  const historia = [
    g('2026-12-10', '9999.00', 'salidas'),
    g('2026-11-10', '3000.00', 'salidas'),
    g('2026-10-10', '2000.00', 'salidas'),
    g('2026-10-12', '500.00', 'salidas', {
      tipo: 'ingreso',
      devolucion: true,
      categorias: [{ id: 'salidas', base: '-500.00' }],
    }),
    g('2026-10-01', '20000.00', 'casa'),
    g('2026-10-02', '1500.00', 'salud'),
    g('2026-11-20', '900.00', 'interes', { tipo: 'pago_deuda' }),
    g('2026-11-21', '4000.00', 'x', { tipo: 'transferencia', categorias: [] }),
  ];
  it('usa los meses terminados, no el que corre', () =>
    expect(mesesCerrados(historia, HOY)).toEqual(['2026-10-01', '2026-11-01']));
  it('solo propone tocar el día a día: ni casa, ni salud', () =>
    expect(
      gastosAjustables(
        historia,
        [cat('salidas', 'flexible'), cat('casa', 'fijo'), cat('salud', 'flexible', 'first-aid')],
        HOY,
      ),
    ).toEqual([{ id: 'salidas', meses: ['1500.00', '3000.00'] }]));
  it('separa los intereses de los pagos de deudas', () =>
    expect(interesesAlMes(historia, HOY)).toBe('450.00'));
});

describe('lo ya comprometido', () => {
  it('suma las metas con fecha, menos la que se mira', () => {
    const metas = [
      meta('a', '12000.00', '2027-12-30'),
      meta('b', '6000.00', '2027-06-30'),
      meta('c', '9000.00', null),
    ];
    expect(metasAlMes(metas, HOY)).toBe('2000.00');
    expect(metasAlMes(metas, HOY, 'a')).toBe('1000.00');
  });
  it('un SAN cuenta mientras quedan rondas y se juega', () => {
    expect(sanesAlMes([san({})], HOY)).toBe('10000.00');
    expect(sanesAlMes([san({ frecuencia: 'mensual' })], HOY)).toBe('5000.00');
    expect(sanesAlMes([san({ mi_turno: null })], HOY)).toBe('0.00');
    expect(sanesAlMes([san({ fecha_inicio: '2026-01-15' })], HOY)).toBe('0.00');
    expect(sanesAlMes([san({ terminado_en: '2026-12-20' })], HOY)).toBe('0.00');
  });
  it('los límites van al mes que viene si este ya va avanzado', () => {
    expect(mesParaLimites(HOY)).toBe('2027-01-01');
    expect(mesParaLimites('2027-01-05')).toBe('2027-01-01');
  });
});
