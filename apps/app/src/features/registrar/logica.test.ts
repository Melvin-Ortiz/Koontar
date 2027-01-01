import { describe, expect, it } from 'vitest';
import {
  aCuerpo,
  momentoDe,
  partesGuardadas,
  ordenarPorUso,
  fraseRegistro,
  saldoDespues,
  teclear,
  validar,
  type Formulario,
  cobroEnCuenta,
} from './logica';

const base: Formulario = {
  tipo: 'gasto',
  monto: '',
  cuentaId: 'c1',
  destinoId: null,
  montoDestino: '',
  categoriaId: 'k1',
  fecha: '2027-01-15',
  descripcion: '',
  nota: '',
  interes: '',
  tasa: '',
  etiquetas: [],
  divisiones: [],
  moneda: null,
  montoCuenta: '',
  viajeId: null,
  devolucion: false,
};

describe('teclado numérico', () => {
  it('escribe montos con dos decimales como máximo', () => {
    let m = '';
    for (const k of ['1', '2', '5', '0', '.', '5', '0', '9']) m = teclear(m, k);
    expect(m).toBe('1250.50');
    expect(teclear('', '.')).toBe('0.');
    expect(teclear('0', '7')).toBe('7');
    expect(teclear('12.', '.')).toBe('12.');
    expect(teclear('125', 'borrar')).toBe('12');
  });
});

describe('validar y armar', () => {
  it('pide monto y cuenta', () => {
    expect(validar({ ...base, cuentaId: null })).toMatchObject({
      monto: expect.any(String),
      cuenta: expect.any(String),
    });
  });
  it('entre monedas pide lo que llega', () => {
    const f = { ...base, tipo: 'transferencia' as const, monto: '6100', destinoId: 'c2' };
    expect(validar(f, 'DOP', 'USD').montoDestino).toBeDefined();
    expect(validar({ ...f, montoDestino: '100' }, 'DOP', 'USD')).toEqual({});
  });
  it('la división debe cuadrar', () => {
    const f = {
      ...base,
      monto: '100',
      divisiones: [
        { categoriaId: 'a', monto: '40' },
        { categoriaId: 'b', monto: '50' },
      ],
    };
    expect(validar(f).division).toBeDefined();
    expect(
      validar({
        ...f,
        divisiones: [
          { categoriaId: 'a', monto: '40' },
          { categoriaId: 'b', monto: '60' },
        ],
      }),
    ).toEqual({});
  });
  it('arma el cuerpo del servidor', () => {
    const c = aCuerpo({ ...base, monto: '1,250.5', descripcion: ' Sirena ' }, 'e1', 's1');
    expect(c).toMatchObject({
      espacio_id: 'e1',
      solicitud_id: 's1',
      tipo: 'gasto',
      monto: '1250.50',
      categoria_id: 'k1',
      descripcion: 'Sirena',
    });
    const p = aCuerpo(
      { ...base, tipo: 'pago_deuda', monto: '5000', destinoId: 'v', interes: '450' },
      'e1',
      's2',
    );
    expect(p).toMatchObject({ cuenta_destino_id: 'v', interes: '450.00' });
    expect(p.categoria_id).toBeUndefined();
  });
  it('ordena por uso', () => {
    expect(
      ordenarPorUso(
        [
          { id: 'a', orden: 1 },
          { id: 'b', orden: 2 },
        ],
        { b: 5 },
      ).map((x) => x.id),
    ).toEqual(['b', 'a']);
  });
});

describe('gastar en otra moneda', () => {
  const tasaDe = (m: string) => ({ DOP: '1', USD: '61.05', MXN: '3.39' })[m] ?? null;
  const enPesosMexicanos = { ...base, monto: '500', moneda: 'MXN' };

  it('estima lo que cobra la cuenta con la tasa del día', () => {
    expect(cobroEnCuenta(enPesosMexicanos, 'DOP', tasaDe)).toEqual({
      moneda: 'MXN',
      estimado: '1695.00',
      monto: '1695.00',
    });
    expect(cobroEnCuenta(enPesosMexicanos, 'USD', tasaDe)?.monto).toBe('27.76');
  });

  it('manda lo que dijo el banco, si la persona lo escribe', () => {
    const c = cobroEnCuenta({ ...enPesosMexicanos, montoCuenta: '1,742.10' }, 'DOP', tasaDe);
    expect(c?.monto).toBe('1742.10');
    const cuerpo = aCuerpo(enPesosMexicanos, 'e', 's', c);
    expect(cuerpo).toMatchObject({
      monto: '1742.10',
      moneda_original: 'MXN',
      monto_original: '500.00',
    });
  });

  it('en la moneda de la cuenta, o en un pase, no hay nada que convertir', () => {
    expect(cobroEnCuenta({ ...enPesosMexicanos, moneda: 'DOP' }, 'DOP', tasaDe)).toBeNull();
    expect(cobroEnCuenta({ ...enPesosMexicanos, tipo: 'transferencia' }, 'DOP', tasaDe)).toBeNull();
    expect(aCuerpo(base, 'e', 's')).toMatchObject({ moneda_original: null, viaje_id: null });
  });

  it('sin tasa, pide el monto', () => {
    const f = { ...enPesosMexicanos, moneda: 'GBP' };
    const c = cobroEnCuenta(f, 'DOP', tasaDe);
    expect(c?.monto).toBeNull();
    expect(validar(f, 'DOP', undefined, c).montoCuenta).toBe('Escribe cuánto fue en DOP.');
  });

  it('las partes en otra moneda suman justo lo que cobró la cuenta', () => {
    const f = {
      ...enPesosMexicanos,
      divisiones: [
        { categoriaId: 'a', monto: '166.67' },
        { categoriaId: 'b', monto: '166.67' },
        { categoriaId: 'c', monto: '166.66' },
      ],
    };
    const partes = aCuerpo(f, 'e', 's', cobroEnCuenta(f, 'DOP', tasaDe)).divisiones as {
      monto: string;
    }[];
    expect(partes.reduce((s, p) => s + Math.round(Number(p.monto) * 100), 0)).toBe(169500);
  });
});

describe('categorías según la hora', () => {
  const cats = [
    { id: 'super', orden: 1 },
    { id: 'cafe', orden: 2 },
    { id: 'bar', orden: 3 },
  ];
  const usos = { super: 6, cafe: 4, 'cafe@manana-semana': 4, bar: 3, 'bar@noche-finde': 3 };
  const orden = (m?: string) => ordenarPorUso(cats, usos, m).map((c) => c.id);

  it('pone primero lo de esa hora y ese tipo de día', () => {
    expect(orden()).toEqual(['super', 'cafe', 'bar']);
    expect(orden(momentoDe(8, 2))).toEqual(['cafe', 'super', 'bar']);
    expect(orden(momentoDe(22, 6))[0]).toBe('bar');
    expect(orden(momentoDe(13, 3))).toEqual(['super', 'cafe', 'bar']);
  });
  it('la madrugada cuenta como noche', () => {
    expect(momentoDe(2, 1)).toBe('noche-semana');
    expect(momentoDe(11, 0)).toBe('mediodia-finde');
  });
});

describe('editar no pierde lo que ya tenía', () => {
  it('un gasto dividido vuelve con sus partes, y suman el total', () => {
    const r = partesGuardadas(
      { tipo: 'gasto', partidas: [{ importe: '-100.00', importe_base: '-6105.00' }] },
      [
        { categoria_id: 'a', importe_base: '4070.00' },
        { categoria_id: 'b', importe_base: '2035.00' },
      ],
      '100.00',
    );
    expect(r.divisiones).toEqual([
      { categoriaId: 'a', monto: '66.67' },
      { categoriaId: 'b', monto: '33.33' },
    ]);
  });
  it('un pago de préstamo vuelve con su interés', () => {
    expect(
      partesGuardadas(
        {
          tipo: 'pago_deuda',
          partidas: [
            { importe: '-8000.00', importe_base: '-8000.00' },
            { importe: '5500.00', importe_base: '5500.00' },
          ],
        },
        [{ categoria_id: 'i', importe_base: '2500.00' }],
        '8000.00',
      ).interes,
    ).toBe('2500.00');
  });
  it('una devolución sigue siendo una devolución', () => {
    const p = { tipo: 'ingreso', partidas: [{ importe: '500.00', importe_base: '500.00' }] };
    const r = partesGuardadas(p, [{ categoria_id: 'a', importe_base: '-500.00' }], '500.00');
    expect(r).toEqual({ devolucion: true, divisiones: [], interes: '' });
    expect(aCuerpo({ ...base, tipo: 'ingreso', ...r }, 'e', 's')).toMatchObject({
      devolucion: true,
    });
    expect(aCuerpo({ ...base, ...r }, 'e', 's')).toMatchObject({ devolucion: false });
  });
});

describe('cómo queda la cuenta', () => {
  it('un gasto baja el saldo y un ingreso lo sube', () => {
    expect(saldoDespues('5480.84', '1250', 'gasto')).toBe('4230.84');
    expect(saldoDespues('5480.84', '0.16', 'ingreso')).toBe('5481.00');
  });
  it('una transferencia y un pago salen de la cuenta', () => {
    expect(saldoDespues('100.00', '40', 'transferencia')).toBe('60.00');
    expect(saldoDespues('100.00', '150', 'pago_deuda')).toBe('-50.00');
  });
  it('un gasto con tarjeta sube lo que debes', () => {
    expect(saldoDespues('-61516.21', '100', 'gasto')).toBe('-61616.21');
  });
});

describe('la frase del pie', () => {
  const x = {
    tipo: 'gasto' as const,
    devolucion: false,
    monto: 'RD$ 1,250.00',
    cuenta: 'Efectivo',
    destino: null,
    categoria: 'Supermercado',
    dia: 'Hoy',
  };
  it('dice qué se guarda, de dónde sale y cuándo', () => {
    expect(fraseRegistro(x)).toEqual({
      titular: 'Gastas RD$ 1,250.00',
      detalle: 'Sale de Efectivo · Supermercado · Hoy',
    });
    expect(fraseRegistro({ ...x, tipo: 'ingreso', categoria: null }).detalle).toBe(
      'Entra a Efectivo · Hoy',
    );
  });
  it('mientras falte algo, dice el siguiente paso', () => {
    expect(fraseRegistro({ ...x, monto: null }).titular).toBe('Escribe el monto');
    expect(fraseRegistro({ ...x, tipo: 'transferencia' }).titular).toBe('Elige a dónde va');
    expect(fraseRegistro({ ...x, tipo: 'pago_deuda' }).titular).toBe('Elige qué deuda pagas');
  });
  it('en una transferencia y un pago se dice a dónde va', () => {
    const y = { ...x, destino: 'Popular' };
    expect(fraseRegistro({ ...y, tipo: 'transferencia' })).toEqual({
      titular: 'Pasas RD$ 1,250.00 a Popular',
      detalle: 'Sale de Efectivo · Hoy',
    });
    expect(fraseRegistro({ ...y, destino: 'Visa', tipo: 'pago_deuda' }).titular).toBe(
      'Pagas RD$ 1,250.00 de Visa',
    );
  });
});
