import { describe, expect, it } from 'vitest';

import type { Categoria, CuentaConSaldo, MovimientoFila } from '@/lib/tipos';

import { enTandas } from './tandas';
import type { Estado, LineaEstado } from './lectura/tipos';
import {
  buscarPases,
  comercioDe,
  cuentasPosibles,
  filaParaEnviar,
  hacerHistorial,
  invertir,
  solicitudes,
  sugerir,
  vieneAlReves,
} from './preparar';

const cuenta = (id: string, x: Partial<CuentaConSaldo> = {}) =>
  ({
    id,
    nombre: id,
    tipo: 'banco',
    moneda: 'DOP',
    institucion_id: null,
    principal: false,
    archivada_en: null,
    saldo: '0.00',
    ...x,
  }) as CuentaConSaldo;

const categoria = (nombre: string, tipo: 'gasto' | 'ingreso' = 'gasto') =>
  ({ id: nombre, nombre, tipo, archivada_en: null, sistema: null }) as Categoria;

const CATEGORIAS = [
  ...['Supermercado', 'Combustible', 'Salidas', 'Transporte', 'Internet y teléfono'].map((n) =>
    categoria(n),
  ),
  ...['Intereses y cargos', 'Suscripciones', 'Salud y farmacia', 'Luz'].map((n) => categoria(n)),
  categoria('Sueldo', 'ingreso'),
];

const linea = (n: number, monto: string, descripcion: string, x: Partial<LineaEstado> = {}) =>
  ({
    numero: n,
    fecha: '2026-11-10',
    posteo: null,
    descripcion,
    referencia: null,
    monto,
    saldo: null,
    signoDudoso: false,
    noCuadra: false,
    ...x,
  }) as LineaEstado;

const banco = cuenta('nomina');
const ahorro = cuenta('ahorro', { tipo: 'ahorro' });
const efectivo = cuenta('billetera', { tipo: 'efectivo' });
const visa = cuenta('visa', { tipo: 'tarjeta' });
const ctx = (c: CuentaConSaldo, cuentas = [banco, ahorro, efectivo, visa]) => ({
  cuenta: c,
  cuentas,
  categorias: CATEGORIAS,
  historial: new Map<string, string>(),
});

describe('qué es cada línea', () => {
  it.each([
    ['-3245.75', 'COMPRA SUPERMERCADO NACIONAL', 'gasto', 'Supermercado'],
    ['-1800.00', 'SHELL AVENIDA DEMO', 'gasto', 'Combustible'],
    ['-845.25', 'PEDIDOSYA DEMO', 'gasto', 'Salidas'],
    ['-342.18', 'UBER TRIP', 'gasto', 'Transporte'],
    ['-420.00', 'UBER EATS', 'gasto', 'Salidas'],
    ['-1295.00', 'CLARO:8090000000', 'gasto', 'Internet y teléfono'],
    ['-500.00', 'DEBITO PIN PESOS', 'gasto', null],
    ['-75.00', 'Cargo Mes VD-0000 FEB/2026', 'gasto', 'Intereses y cargos'],
    ['-2.25', 'Imp. transferencia o cheque', 'gasto', 'Intereses y cargos'],
    ['-1.50', 'Reten.ley 288-04 .15% DGII RD$', 'gasto', 'Intereses y cargos'],
    ['28350.50', 'Credito Nomina Empresarial', 'ingreso', 'Sueldo'],
    ['450.00', 'REVERSO CONSUMO TIENDA X', 'devolucion', null],
    ['-77.00', 'ALGO QUE NADIE CONOCE', 'gasto', null],
  ])('%s %s', (monto, texto, trato, cat) => {
    expect(sugerir(linea(1, monto, texto), ctx(banco))).toMatchObject({ trato, categoriaId: cat });
  });

  it('un retiro de cajero pasa al efectivo, y su reverso vuelve', () => {
    expect(sugerir(linea(1, '-2000.00', 'Ret. VISA BANCO'), ctx(banco))).toMatchObject({
      trato: 'transferencia',
      otraCuentaId: 'billetera',
    });
    const vuelta = sugerir(linea(1, '2000.00', 'Rev. Retiro Visa Debito en RD$'), ctx(banco));
    expect(filaParaEnviar(linea(1, '2000.00', 'x'), vuelta, 'nomina', 's')).toMatchObject({
      tipo: 'transferencia',
      monto: '2000.00',
      cuenta_id: 'billetera',
      cuenta_destino_id: 'nomina',
    });
    expect(sugerir(linea(1, '-100.00', 'COMISION RETIRO CAJERO ATH'), ctx(banco)).trato).toBe(
      'gasto',
    );
  });

  it('pagar la tarjeta no es un gasto ni un ingreso', () => {
    expect(sugerir(linea(1, '-5000.00', 'PAGO TARJETA DE CREDITO'), ctx(banco))).toMatchObject({
      trato: 'pago_deuda',
      otraCuentaId: 'visa',
    });
    const pago = sugerir(linea(1, '5000.00', 'SU PAGO GRACIAS'), ctx(visa));
    expect(pago.trato).toBe('pago_deuda');
    expect(filaParaEnviar(linea(1, '5000.00', 'SU PAGO GRACIAS'), pago, 'visa', 's')).toMatchObject(
      {
        tipo: 'pago_deuda',
        cuenta_id: 'nomina',
        cuenta_destino_id: 'visa',
      },
    );
    // Sin otra cuenta de dónde salga, solo baja la deuda.
    expect(sugerir(linea(1, '5000.00', 'SU PAGO GRACIAS'), ctx(visa, [visa])).trato).toBe('ajuste');
    expect(sugerir(linea(1, '-300.00', 'CARGO POR PAGO TARDIO'), ctx(visa)).trato).toBe('gasto');
  });

  it('repite la categoría que la persona usó antes con ese comercio', () => {
    const historial = hacerHistorial(
      [
        { descripcion: 'COLMADO LA ESQUINA 0012', categoriaId: 'Salidas' },
        { descripcion: 'COLMADO LA ESQUINA 0044', categoriaId: 'Salidas' },
        { descripcion: 'COLMADO LA ESQUINA', categoriaId: 'Supermercado' },
      ],
      null,
    );
    expect(comercioDe('COLMADO LA ESQUINA 0099')).toBe('colmado esquina');
    // El código detrás del asterisco cambia en cada cobro: el comercio es el mismo.
    expect(comercioDe('ANUNCIOS *AB12CD34')).toBe(comercioDe('ANUNCIOS *ZX98YW76'));
    expect(
      sugerir(linea(1, '-50.00', 'COLMADO LA ESQUINA 0099'), { ...ctx(banco), historial }),
    ).toMatchObject({ categoriaId: 'Salidas' });
  });
});

describe('identificador de cada línea', () => {
  const lineas = [
    linea(1, '-90.00', 'CAFE'),
    linea(2, '-90.00', 'CAFE'),
    linea(3, '-91.00', 'CAFE'),
  ];
  it('sale igual cada vez, distinto entre líneas y entre cuentas', () => {
    const a = solicitudes('c1', lineas);
    expect(solicitudes('c1', lineas)).toEqual(a);
    expect(new Set([...a, ...solicitudes('c2', lineas)]).size).toBe(6);
    expect(
      a.every((x) => /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/.test(x)),
    ).toBe(true);
  });
});

describe('pases entre cuentas propias', () => {
  const mov = (id: string, importe: string, fecha: string, x: Partial<MovimientoFila> = {}) =>
    ({
      id,
      tipo: importe.startsWith('-') ? 'gasto' : 'ingreso',
      fecha,
      descripcion: 'Debito por Transferencia',
      comercio: null,
      estado: 'confirmado',
      partidas: [{ cuenta_id: 'nomina', importe, importe_base: importe }],
      categorias: [],
      ...x,
    }) as unknown as MovimientoFila;
  const cuentas = new Map([banco, ahorro, efectivo, visa].map((c) => [c.id, c]));

  it('une el mismo dinero visto desde el otro banco, una sola vez y el del mismo día primero', () => {
    const lineas = [
      linea(1, '500.00', 'Credito por Transferencia', { fecha: '2026-11-11' }),
      linea(2, '500.00', 'Credito por Transferencia'),
      linea(3, '500.00', 'Credito por Transferencia'),
      linea(4, '700.00', 'DEPOSITO DE UN AMIGO'),
    ];
    const pases = buscarPases(
      lineas,
      new Set(),
      [
        mov('a', '-500.00', '2026-11-10'),
        mov('b', '-700.00', '2026-11-10', { descripcion: 'COMPRA' }),
      ],
      ahorro,
      cuentas,
    );
    expect([...pases]).toEqual([
      [2, { trato: 'transferencia', categoriaId: null, otraCuentaId: 'nomina', unirA: 'a' }],
    ]);
    expect(filaParaEnviar(lineas[1]!, pases.get(2)!, 'ahorro', 's')).toMatchObject({
      cuenta_id: 'nomina',
      cuenta_destino_id: 'ahorro',
      unir_a: 'a',
    });
  });

  it('el pago de la tarjeta se une como pago de deuda', () => {
    const p = buscarPases(
      [linea(1, '5000.00', 'SU PAGO GRACIAS')],
      new Set(),
      [mov('a', '-5000.00', '2026-11-09', { descripcion: 'PAGO TARJETA' })],
      visa,
      cuentas,
    );
    expect(p.get(1)?.trato).toBe('pago_deuda');
  });
});

describe('a qué cuenta va', () => {
  const estado = (x: Partial<Estado>) =>
    ({
      banco: 'do-bhd',
      producto: 'cuenta',
      moneda: 'DOP',
      ultimos4: '1111',
      lineas: [],
      ...x,
    }) as Estado;
  const bhd = (id: string, nombre: string, x: Partial<CuentaConSaldo> = {}) =>
    cuenta(id, { nombre, institucion_id: 'do-bhd', ...x });

  it('no mete un estado en otra cuenta del mismo banco', () => {
    const r = cuentasPosibles(estado({ ultimos4: '2222' }), [bhd('a', 'BHD 1111')]);
    expect(r).toMatchObject({ sugerida: null, esNueva: true });
    expect(
      cuentasPosibles(
        estado({ ultimos4: '2222' }),
        [bhd('a', 'Ahorros')],
        [{ cuenta_id: 'a', institucion_id: 'do-bhd', ultimos4: '1111' }],
      ).sugerida,
    ).toBeNull();
  });

  it('reconoce la cuenta por el nombre, por lo importado antes o por ser la única del banco', () => {
    const dos = [bhd('a', 'Nómina 1111'), bhd('b', 'Ahorro 2222')];
    expect(cuentasPosibles(estado({}), dos).sugerida?.id).toBe('a');
    const sinNumero = [bhd('a', 'Nómina'), bhd('b', 'Ahorro')];
    expect(cuentasPosibles(estado({}), sinNumero).sugerida).toBeNull();
    expect(
      cuentasPosibles(estado({}), sinNumero, [
        { cuenta_id: 'b', institucion_id: 'do-bhd', ultimos4: '1111' },
      ]).sugerida?.id,
    ).toBe('b');
    expect(cuentasPosibles(estado({}), [bhd('a', 'Nómina')]).sugerida?.id).toBe('a');
  });

  it('separa tarjetas de cuentas y pesos de dólares', () => {
    const r = cuentasPosibles(estado({ producto: 'tarjeta', moneda: 'USD' }), [
      bhd('a', 'BHD'),
      bhd('b', 'Visa', { tipo: 'tarjeta' }),
      bhd('c', 'Visa US', { tipo: 'tarjeta', moneda: 'USD' }),
    ]);
    expect(r.sugerida?.id).toBe('c');
  });
});

describe('signos al revés', () => {
  it('un archivo de tarjeta con compras en positivo se voltea solo', () => {
    const e = {
      producto: null,
      saldoInicial: null,
      saldoFinal: null,
      lineas: [linea(1, '100.00', 'A'), linea(2, '50.00', 'B'), linea(3, '-90.00', 'PAGO')],
    } as unknown as Estado;
    expect(vieneAlReves(e, 'tarjeta')).toBe(true);
    expect(vieneAlReves(e, 'banco')).toBe(false);
    expect(invertir(e).lineas.map((l) => l.monto)).toEqual(['-100.00', '-50.00', '90.00']);
  });
});

it('parte los envíos grandes sin partir un día, del más nuevo al más viejo', () => {
  const filas = ['2026-01-01', '2026-01-03', '2026-01-02', '2026-01-02'].map((fecha) => ({
    fecha,
  }));
  expect(enTandas(filas, 10)).toEqual([[0, 1, 2, 3]]);
  expect(enTandas(filas, 2)).toEqual([[1], [2, 3], [0]]);
});
