import { fechas } from '@koontar/core';
import { describe, expect, it } from 'vitest';

import type { Hecho } from '../historia/datos';
import { buscarCobros, totalAlMes } from './logica';

let n = 0;
const gasto = (fecha: string, nombre: string, monto: string, x: Partial<Hecho> = {}): Hecho => ({
  id: `m${++n}`,
  tipo: 'gasto',
  fecha,
  nombre,
  importe: `-${monto}`,
  base: `-${monto}`,
  cuentaId: 'a',
  otraCuentaId: null,
  categorias: [{ id: 'c', base: monto }],
  recurrenteId: null,
  ...x,
});
const HOY = '2026-12-20';
const cada = (
  desde: string,
  veces: number,
  nombre: string,
  monto: string | ((i: number) => string),
) =>
  Array.from({ length: veces }, (_, i) =>
    gasto(fechas.sumarMeses(desde, i), nombre, typeof monto === 'string' ? monto : monto(i)),
  );
const buscar = (h: Hecho[], op = {}) => buscarCobros(h, () => 'DOP', HOY, op);

describe('cobros que se repiten', () => {
  it('encuentra una suscripción mensual y cuándo vuelve', () => {
    const [c, ...mas] = buscar(cada('2026-08-05', 5, 'NETFLIX.COM 8845', '690.00'));
    expect(mas).toHaveLength(0);
    expect(c).toMatchObject({
      frecuencia: 'mensual',
      esSuscripcion: true,
      monto: '690.00',
      alMes: '690.00',
      ultima: '2026-12-05',
      proxima: '2027-01-05',
      parado: false,
      variable: false,
      cambio: null,
    });
  });

  it('avisa cuando sube de precio', () => {
    const [c] = buscar(cada('2026-08-05', 5, 'SPOTIFY', (i) => (i < 4 ? '299.00' : '349.00')));
    expect(c?.cambio).toEqual({ antes: '299.00', ahora: '349.00', fecha: '2026-12-05' });
    expect(c?.monto).toBe('349.00');
  });

  it('la luz cambia de monto y sigue siendo fija: usa el promedio', () => {
    const montos = ['2100.00', '2900.00', '2450.00', '3100.00'];
    const [c] = buscar(cada('2026-09-12', 4, 'EDESUR DOMINICANA', (i) => montos[i]!));
    expect(c).toMatchObject({ variable: true, cambio: null, alMes: '2816.66' });
  });

  it('un supermercado cada semana no es un cobro fijo', () => {
    const h = Array.from({ length: 8 }, (_, i) =>
      gasto(fechas.sumarDias('2026-10-20', i * 7), 'JUMBO LUPERON', '3500.00'),
    );
    expect(buscar(h)).toHaveLength(0);
  });

  it('compras sueltas en un comercio con montos distintos no cuentan', () => {
    const montos = ['850.00', '4200.00', '199.00', '1250.00'];
    expect(buscar(cada('2026-09-01', 4, 'FERRETERIA DEMO', (i) => montos[i]!))).toHaveLength(0);
  });

  it('dos planes del mismo comercio son dos cobros', () => {
    const h = [
      ...cada('2026-08-03', 5, 'APPLE.COM/BILL', '59.00'),
      ...cada('2026-08-19', 4, 'APPLE.COM/BILL', '650.00'),
    ];
    expect(buscar(h).map((c) => c.monto)).toEqual(['650.00', '59.00']);
  });

  it('el que dejó de llegar queda como parado y no suma', () => {
    const c = buscar(cada('2026-05-05', 4, 'HBO MAX', '450.00'));
    expect(c[0]?.parado).toBe(true);
    expect(totalAlMes(c)).toBe('0.00');
  });

  it('anual: pesa la doceava parte cada mes', () => {
    const [c] = buscar([
      gasto('2025-12-10', 'GODADDY', '1200.00'),
      gasto('2026-12-10', 'GODADDY', '1200.00'),
    ]);
    expect(c).toMatchObject({ frecuencia: 'anual', alMes: '100.00', proxima: '2027-12-10' });
  });

  it('una suscripción conocida se reconoce desde la segunda vez; otra cosa, desde la tercera', () => {
    expect(buscar(cada('2026-11-08', 2, 'DISNEY PLUS', '400.00'))).toHaveLength(1);
    expect(buscar(cada('2026-11-08', 2, 'ACADEMIA DEMO', '400.00'))).toHaveLength(0);
    expect(buscar(cada('2026-10-08', 3, 'ACADEMIA DEMO', '400.00'))).toHaveLength(1);
  });

  it('respeta lo que la persona quitó, los cargos del banco y lo ya programado', () => {
    const h = cada('2026-08-05', 5, 'NETFLIX', '690.00');
    expect(buscar(h, { ignorados: new Set(['netflix|DOP']) })).toHaveLength(0);
    expect(buscar(cada('2026-08-05', 5, 'COMISION MANEJO DE CUENTA', '175.00'))).toHaveLength(0);
    expect(buscar(h, { programados: new Set(['netflix']) })[0]?.programado).toBe(true);
  });

  it('un mes sin importar no rompe el ritmo', () => {
    const h = cada('2026-06-05', 7, 'CLARO DOMINICANA', '1800.00').filter(
      (x) => x.fecha !== '2026-09-05',
    );
    expect(buscar(h)[0]).toMatchObject({ frecuencia: 'mensual', veces: 6 });
  });
});
