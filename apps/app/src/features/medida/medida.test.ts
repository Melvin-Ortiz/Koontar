import { describe, expect, it } from 'vitest';

import { descansar, mejoras, queSigue, type DatosMedida } from './logica';
import { proximaDelDia, sinMonto, sinTener, totalElegidos, type Elegido } from './siempre';

const NADA: DatosMedida = {
  objetivo: null,
  conSueldo: false,
  fijos: 0,
  vistos: 0,
  tarjetas: [],
  prestamos: [],
  conLimite: false,
  metas: [],
  avisos: null,
  conBanco: false,
  conPin: false,
  instalada: null,
};
const ids = (d: DatosMedida) => mejoras(d).map((m) => m.id);

describe('a tu medida', () => {
  it('solo ofrece lo que le aplica a cada quien', () => {
    expect(ids(NADA)).toEqual(['sueldo', 'fijos', 'limite', 'meta', 'banco', 'pin']);
    const d = {
      ...NADA,
      tarjetas: [{ id: 't', nombre: 'Visa', conFechas: false, conInteres: true }],
      metas: [{ id: 'm', nombre: 'Viaje', sola: false }],
    };
    expect(ids(d)).toContain('tarjeta');
    expect(mejoras(d).find((m) => m.id === 'tarjeta')!.ruta).toBe('/cuenta/t?editar=1');
    expect(mejoras(d).find((m) => m.id === 'solo')!.porque).toContain('Viaje');
  });

  it('pone primero lo que quiere lograr, y los pagos que ya se vieron', () => {
    const p = [{ id: 'p', nombre: 'Préstamo', conInteres: false }];
    expect(ids({ ...NADA, objetivo: 'deudas', prestamos: p })[0]).toBe('interes');
    expect(ids({ ...NADA, objetivo: 'ahorrar' })[0]).toBe('meta');
    expect(ids({ ...NADA, vistos: 3 })[0]).toBe('fijos');
  });

  it('«Ahora no» deja descansar: no sale otra enseguida, y esa no vuelve sola', () => {
    const lista = mejoras(NADA);
    const DIA = 86_400_000;
    expect(queSigue(lista, undefined, 0)!.id).toBe('sueldo');
    const x = descansar(undefined, 'sueldo', 0);
    expect(queSigue(lista, x, 2 * DIA)).toBeNull();
    expect(queSigue(lista, x, 4 * DIA)!.id).toBe('fijos');
    const y = descansar(x, 'fijos', 4 * DIA);
    expect(queSigue(lista, y, 9 * DIA)).toBeNull();
    expect(queSigue(lista, y, 12 * DIA)!.id).toBe('limite');
  });
});

describe('pagos de siempre', () => {
  it('no repite los que ya tiene', () => {
    const r = sinTener([
      { nombre: 'Edesur', categoria: 'Luz' },
      { nombre: 'NETFLIX.COM', categoria: 'Suscripciones' },
    ]).map((x) => x.clave);
    expect(r).not.toContain('luz');
    expect(r).not.toContain('netflix');
    expect(r).toContain('musica');
  });

  it('busca la próxima vez que cae ese día', () => {
    expect(proximaDelDia(5, '2027-01-02')).toBe('2027-01-05');
    expect(proximaDelDia(2, '2027-01-02')).toBe('2027-01-02');
    expect(proximaDelDia(1, '2026-12-15')).toBe('2027-01-01');
    expect(proximaDelDia(31, '2027-02-10')).toBe('2027-02-28');
  });

  it('suma lo escrito y dice cuál está sin monto', () => {
    const x = (clave: string, monto: string): Elegido => ({
      clave,
      nombre: clave,
      icono: 'house',
      monto,
      dia: 1,
      categoriaId: null,
      cuentaId: null,
    });
    expect(totalElegidos([x('a', '1,500'), x('b', '')])).toBe('1500.00');
    expect(sinMonto([x('a', '1,500'), x('b', '')])!.clave).toBe('b');
    expect(sinMonto([x('a', '10')])).toBeNull();
  });
});
