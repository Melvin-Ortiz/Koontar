import { describe, expect, it } from 'vitest';

import {
  aCambiosCuenta,
  aCuerpoCuenta,
  agrupar,
  amortizacion,
  compararEstrategias,
  cuotaSugerida,
  deudasDelPlan,
  formVacio,
  leerPorcentaje,
  minimoEstimado,
  monto,
  patrimonioNeto,
  rendimientoCertificado,
  saldoPorDia,
  textoMeses,
  validarCuenta,
  validarValoracion,
  variacion,
  type CuentaDeuda,
} from './logica';

describe('lectura segura de montos', () => {
  it('acepta números JSON y texto', () => {
    expect(monto(1250.5)).toBe('1250.50');
    expect(monto('-300')).toBe('-300.00');
    expect(monto(null)).toBe('0.00');
    expect(monto('12.345678')).toBe('12.35');
  });
});

describe('grupos y patrimonio', () => {
  it('agrupa por tipo y suma en moneda base', () => {
    const g = agrupar([
      { tipo: 'efectivo', valor_base: '1000.00' },
      { tipo: 'banco', valor_base: 2500.25 },
      { tipo: 'ahorro', valor_base: null },
      { tipo: 'tarjeta', valor_base: '-800.00' },
      { tipo: 'bien', valor_base: '500000' },
    ] as const);
    expect(g.map((x) => x.clave)).toEqual(['disponible', 'deudas', 'bienes']);
    expect(g[0]!.total).toBe('3500.25');
    expect(g[0]!.faltaTasa).toBe(true);
    expect(g[1]!.total).toBe('-800.00');
  });

  it('calcula el neto y la variación', () => {
    expect(patrimonioNeto('10000.00', 2500.5)).toBe('7499.50');
    expect(
      variacion([
        { mes: '2027-01-01', patrimonio: '100' },
        { mes: '2027-02-01', patrimonio: '80.5' },
      ]),
    ).toEqual({ cambio: '-19.50', desde: '2027-01-01' });
    expect(variacion([{ mes: '2027-01-01', patrimonio: '100' }])).toBeNull();
  });
});

describe('deudas', () => {
  it('estima el mínimo de una tarjeta con piso de 500', () => {
    expect(minimoEstimado('tarjeta', '-20000.00', 5, null)).toBe('1000.00');
    expect(minimoEstimado('tarjeta', '-4000.00', null, null)).toBe('500.00');
    expect(minimoEstimado('tarjeta', '-300.00', null, null)).toBe('300.00');
    // El piso de RD$ 500 no vale para una tarjeta en dólares: pagaría la deuda entera.
    expect(minimoEstimado('tarjeta', '-184.20', 5, null, undefined, 'USD')).toBe('10.00');
    expect(minimoEstimado('tarjeta', '-2000.00', 5, null, undefined, 'USD')).toBe('100.00');
    expect(minimoEstimado('prestamo', '-50000.00', null, '2500')).toBe('2500.00');
    expect(minimoEstimado('prestamo', '-1000.00', null, '2500')).toBe('1000.00');
    expect(minimoEstimado('otra_deuda', '-1000.00', null, null)).toBe('0.00');
    // Préstamo sin cuota escrita: la cuota fija de su monto, tasa y plazo.
    expect(
      minimoEstimado('prestamo', '-650000.00', null, null, {
        monto_original: '900000',
        tasa_anual: '13.5',
        plazo_meses: 60,
      }),
    ).toBe('20708.86');
  });

  it('prepara las deudas en moneda base y omite las sin tasa de cambio', () => {
    const cuentas: CuentaDeuda[] = [
      {
        id: 'a',
        nombre: 'Visa',
        tipo: 'tarjeta',
        moneda: 'DOP',
        saldo: -20000,
        valor_base: -20000,
        tasa_anual: 60,
        pago_minimo_pct: 5,
        cuota: null,
      },
      {
        id: 'b',
        nombre: 'Carro',
        tipo: 'prestamo',
        moneda: 'USD',
        saldo: '-1000.00',
        valor_base: '-60000.00',
        tasa_anual: '12',
        pago_minimo_pct: null,
        cuota: '100',
      },
      {
        id: 'c',
        nombre: 'Mastercard USD',
        tipo: 'tarjeta',
        moneda: 'USD',
        saldo: '-50',
        valor_base: null,
        tasa_anual: null,
        pago_minimo_pct: null,
        cuota: null,
      },
      {
        id: 'd',
        nombre: 'Pagada',
        tipo: 'tarjeta',
        moneda: 'DOP',
        saldo: '0',
        valor_base: '0',
        tasa_anual: '60',
        pago_minimo_pct: null,
        cuota: null,
      },
      {
        id: 'e',
        nombre: 'Banco',
        tipo: 'banco',
        moneda: 'DOP',
        saldo: '500',
        valor_base: '500',
        tasa_anual: null,
        pago_minimo_pct: null,
        cuota: null,
      },
    ];
    const tasas: Record<string, string | null> = { a: '1', b: '60', c: null, d: '1', e: '1' };
    const r = deudasDelPlan(cuentas, (id) => tasas[id] ?? null);
    expect(r.sinCambio).toEqual(['c']);
    expect(r.deudas.map((d) => [d.id, d.saldo, d.minimo, d.tasaAnual])).toEqual([
      ['a', '20000.00', '1555.56', 60],
      ['b', '60000.00', '6000.00', 12],
    ]);
  });

  it('una tarjeta sin tasa no pasa por gratis: usa la usual y va antes que un préstamo barato', () => {
    const base = { moneda: 'DOP', pago_minimo_pct: 5, cuota: null };
    const { deudas } = deudasDelPlan(
      [
        {
          ...base,
          id: 'carro',
          nombre: 'Carro',
          tipo: 'prestamo',
          saldo: '-600000',
          valor_base: '-600000',
          tasa_anual: 14.5,
          cuota: '20000',
        },
        {
          ...base,
          id: 'visa',
          nombre: 'Visa',
          tipo: 'tarjeta',
          saldo: '-60000',
          valor_base: '-60000',
          tasa_anual: null,
        },
        {
          ...base,
          id: 'tio',
          nombre: 'Tío',
          tipo: 'otra_deuda',
          saldo: '-20000',
          valor_base: '-20000',
          tasa_anual: null,
          redito_pct: 10,
        },
      ],
      () => '1',
    );
    expect(deudas.map((d) => [d.id, d.tasaAnual, d.tieneTasa, d.minimo])).toEqual([
      ['carro', 14.5, true, '20000.00'],
      ['visa', 58, false, '4566.67'],
      // Un rédito del 10 % al mes es un 120 % al año: es la más cara de todas.
      ['tio', 120, true, '2000.00'],
    ]);
    expect(compararEstrategias(deudas, '0', '2027-01-15').avalancha.orden).toEqual([
      'tio',
      'visa',
      'carro',
    ]);
  });

  it('compara avalancha y bola de nieve', () => {
    const deudas = [
      { id: 'a', nombre: 'Tarjeta', saldo: '20000.00', tasaAnual: 60, minimo: '1000.00' },
      { id: 'b', nombre: 'Préstamo', saldo: '5000.00', tasaAnual: 12, minimo: '500.00' },
    ];
    const c = compararEstrategias(deudas, '2000.00', '2027-01-15');
    expect(c.avalancha.orden).toEqual(['a', 'b']);
    expect(c.bola.orden).toEqual(['b', 'a']);
    expect(c.minimoTotal).toBe('1500.00');
    expect(c.avalancha.libreEn).not.toBeNull();
    expect(Number(c.ahorroAvalancha)).toBeGreaterThanOrEqual(0);
  });

  it('dice los meses en palabras', () => {
    expect(textoMeses(1)).toBe('1 mes');
    expect(textoMeses(8)).toBe('8 meses');
    expect(textoMeses(12)).toBe('1 año');
    expect(textoMeses(27)).toBe('2 años y 3 meses');
  });
});

describe('cálculos por tipo', () => {
  it('arma la tabla de amortización o dice qué falta', () => {
    const r = amortizacion(
      {
        monto_original: 100000 as unknown as string,
        tasa_anual: '12',
        plazo_meses: 12,
        cuota: null,
        fecha_inicio: '2027-01-01',
      },
      '2027-03-15',
    );
    expect('filas' in r && r.filas.length).toBe(12);
    expect('filas' in r && r.pagadas).toBe(3);
    // Sin fecha y sin deuda conocida: ninguna cuota se da por pagada.
    const sinFecha = amortizacion(
      {
        monto_original: '900000',
        tasa_anual: '13.5',
        plazo_meses: 60,
        cuota: null,
        fecha_inicio: null,
      },
      '2026-12-28',
    );
    expect('filas' in sinFecha && sinFecha.pagadas).toBe(0);
    expect('filas' in sinFecha && sinFecha.filas[0]?.fecha).toBe('2027-01-28');
    // Sin fecha y con la deuda de hoy: se estiman las pagadas.
    const conDeuda = amortizacion(
      {
        monto_original: '900000',
        tasa_anual: '13.5',
        plazo_meses: 60,
        cuota: null,
        fecha_inicio: null,
      },
      '2026-12-28',
      '650000.00',
    );
    expect('filas' in conDeuda && conDeuda.pagadas).toBeGreaterThan(15);
    if ('filas' in conDeuda) {
      const proxima = conDeuda.filas[conDeuda.pagadas]!;
      expect(proxima.fecha > '2026-12-28').toBe(true);
      expect(Number(conDeuda.filas[conDeuda.pagadas - 1]!.saldo)).toBeGreaterThanOrEqual(650000);
    }
    expect(
      amortizacion(
        {
          monto_original: null,
          tasa_anual: '12',
          plazo_meses: 12,
          cuota: null,
          fecha_inicio: null,
        },
        '2027-03-15',
      ),
    ).toEqual({ falta: 'el monto que te prestaron' });
    expect(
      amortizacion(
        {
          monto_original: '100000',
          tasa_anual: '120',
          plazo_meses: 12,
          cuota: '100',
          fecha_inicio: null,
        },
        '2027-03-15',
      ),
    ).toEqual({ falta: 'una cuota que cubra los intereses del mes' });
  });

  it('calcula el rendimiento de un certificado', () => {
    const r = rendimientoCertificado('-120000', 12, 10, '2027-01-15', '2027-07-15');
    expect(r).toMatchObject({
      bruto: '1200.00',
      retencion: '120.00',
      neto: '1080.00',
      meses: 6,
      totalNeto: '6480.00',
      vencido: false,
    });
    expect(rendimientoCertificado('1000', null, 10, '2027-01-15', null)).toBeNull();
  });
});

describe('formulario de cuenta', () => {
  it('lee porcentajes', () => {
    expect(leerPorcentaje('24')).toBe('24');
    expect(leerPorcentaje('18,75 %')).toBe('18.75');
    expect(leerPorcentaje('abc')).toBeNull();
  });

  it('sugiere la cuota fija', () => {
    expect(cuotaSugerida({ montoOriginal: '100,000', tasa: '12', plazo: '12' })).toBe('8884.88');
    expect(cuotaSugerida({ montoOriginal: '', tasa: '12', plazo: '12' })).toBeNull();
  });

  it('valida lo esencial', () => {
    const f = {
      ...formVacio('tarjeta', 'DOP'),
      nombre: '',
      saldo: '-50',
      diaCorte: '40',
      tasa: 'x',
    };
    const e = validarCuenta(f, { creando: true, monedaBase: 'DOP' });
    expect(Object.keys(e).sort()).toEqual(['diaCorte', 'nombre', 'saldo', 'tasa']);
    const bien = { ...formVacio('bien', 'DOP'), nombre: 'Casa' };
    expect(validarCuenta(bien, { creando: true, monedaBase: 'DOP' }).saldo).toBeDefined();
    expect(
      validarCuenta({ ...bien, saldo: '3,500,000' }, { creando: true, monedaBase: 'DOP' }),
    ).toEqual({});
  });

  it('arma el cuerpo de crear_cuenta con la deuda en positivo', () => {
    const f = {
      ...formVacio('tarjeta', 'DOP'),
      nombre: ' Visa Popular ',
      saldo: '15,250.50',
      limite: '50000',
      diaCorte: '5',
      diaPago: '25',
      tasa: '60',
      principal: true,
    };
    expect(aCuerpoCuenta(f, 'e1', 'DOP')).toEqual({
      espacio_id: 'e1',
      tipo: 'tarjeta',
      moneda: 'DOP',
      principal: true,
      nombre: 'Visa Popular',
      disponible: false,
      limite_credito: '50000.00',
      dia_corte: '5',
      dia_pago: '25',
      tasa_anual: '60',
      informal: false,
      saldo: '15250.50',
    });
    const usd = {
      ...formVacio('ahorro', 'USD'),
      nombre: 'Dólares',
      saldo: '100',
      tasaCambio: '60,5',
    };
    expect(aCuerpoCuenta(usd, 'e1', 'DOP')).toMatchObject({
      saldo: '100.00',
      tasa: '60.500000',
      moneda: 'USD',
    });
  });

  it('limpia en la edición las columnas que no son del tipo', () => {
    const f = { ...formVacio('banco', 'DOP'), nombre: 'Nómina', limite: '5000', tasa: '10' };
    const c = aCambiosCuenta(f);
    expect(c.limite_credito).toBeNull();
    expect(c.tasa_anual).toBeNull();
    expect(c.nombre).toBe('Nómina');
  });

  it('valida una valoración', () => {
    expect(validarValoracion('1,500,000', '2027-01-10', '2027-01-15')).toEqual({});
    expect(Object.keys(validarValoracion('-1', '2027-02-10', '2027-01-15')).sort()).toEqual([
      'fecha',
      'valor',
    ]);
  });
});

describe('validarCuenta: certificados', () => {
  const cert = { ...formVacio('certificado', 'DOP'), nombre: 'Certificado', saldo: '150000' };
  it('rechaza una tasa de más de 100 % y un vencimiento pasado al crear', () => {
    const e = validarCuenta(
      { ...cert, tasa: '150', vencimiento: '2025-06-28' },
      { creando: true, monedaBase: 'DOP', hoy: '2026-12-28' },
    );
    expect(e.tasa).toBeDefined();
    expect(e.vencimiento).toBeDefined();
  });
  it('acepta un certificado normal', () => {
    const e = validarCuenta(
      { ...cert, tasa: '9.5', vencimiento: '2027-06-28' },
      { creando: true, monedaBase: 'DOP', hoy: '2026-12-28' },
    );
    expect(e).toEqual({});
  });
});

describe('saldo por día', () => {
  const mov = (fecha: string, importe: string, estado = 'confirmado') => ({
    fecha,
    importe,
    estado,
  });

  it('va hacia atrás desde el saldo de hoy', () => {
    const r = saldoPorDia(
      '900.00',
      [mov('2026-12-29', '-100.00'), mov('2026-12-27', '-50.00'), mov('2026-12-27', '1000.00')],
      '2026-12-29',
      4,
    );
    expect(r).toEqual([
      { fecha: '2026-12-26', saldo: '50.00' },
      { fecha: '2026-12-27', saldo: '1000.00' },
      { fecha: '2026-12-28', saldo: '1000.00' },
      { fecha: '2026-12-29', saldo: '900.00' },
    ]);
  });

  it('no cuenta lo que falta por confirmar ni lo fechado después: el saldo ya es el de hoy', () => {
    const r = saldoPorDia(
      '900.00',
      [mov('2026-12-28', '-500.00', 'por_confirmar'), mov('2026-12-31', '-100.00')],
      '2026-12-29',
      2,
    );
    expect(r.map((x) => x.saldo)).toEqual(['900.00', '900.00']);
  });
});

describe('un préstamo que ya se está pagando', () => {
  const f = {
    ...formVacio('prestamo', 'DOP'),
    nombre: 'Carro',
    montoOriginal: '750000',
    tasa: '14.5',
    plazo: '48',
    cuotasPagadas: '10',
    proximaCuota: '2027-01-15',
  };
  it('sale su fecha de inicio y lo que se debe hoy', () => {
    const cuerpo = aCuerpoCuenta(f, 'e1', 'DOP');
    expect(cuerpo.fecha_inicio).toBe('2026-03-15');
    const debe = Number(cuerpo.saldo);
    expect(debe).toBeGreaterThan(600000);
    expect(debe).toBeLessThan(640000);
    const r = amortizacion(
      {
        monto_original: '750000',
        tasa_anual: '14.5',
        plazo_meses: 48,
        cuota: null,
        fecha_inicio: '2026-03-15',
      } as never,
      '2026-12-30',
    );
    expect('pagadas' in r && r.pagadas).toBe(10);
  });
  it('lo que diga la persona manda sobre el plan', () =>
    expect(aCuerpoCuenta({ ...f, saldo: '610000' }, 'e1', 'DOP').saldo).toBe('610000.00'));
  it('no puede tener pagadas todas las cuotas', () =>
    expect(
      validarCuenta({ ...f, cuotasPagadas: '48' }, { creando: true, monedaBase: 'DOP' })
        .cuotasPagadas,
    ).toBeDefined());
});
