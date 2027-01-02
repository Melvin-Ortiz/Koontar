import { describe, expect, it } from 'vitest';

import {
  calcularSueldo,
  compararCategorias,
  faltaParaSaber,
  finDeMes,
  montoPorCobro,
  gastoPorDia,
  ingresoEsperado,
  leerParametros,
  rango,
  tasasVigentes,
  variacion,
  fraseVariacion,
} from './logica';

describe('periodos', () => {
  it('este mes se compara con el mes pasado completo', () => {
    expect(rango('mes', '2027-03-18')).toEqual({
      desde: '2027-03-01',
      hasta: '2027-03-18',
      antDesde: '2027-02-01',
      antHasta: '2027-02-28',
      meses: 1,
    });
  });
  it('3 meses incluye el actual y compara con los 3 anteriores', () => {
    expect(rango('3m', '2027-01-10')).toEqual({
      desde: '2026-11-01',
      hasta: '2027-01-10',
      antDesde: '2026-08-01',
      antHasta: '2026-10-31',
      meses: 3,
    });
  });
});

describe('categorías', () => {
  it('suma subcategorías en su padre y ordena de mayor a menor', () => {
    const r = compararCategorias(
      [
        { categoria_id: 'a', padre_id: null, tipo: 'gasto', total: '100.00' },
        { categoria_id: 'a1', padre_id: 'a', tipo: 'gasto', total: '50.50' },
        { categoria_id: 'b', padre_id: null, tipo: 'gasto', total: '300.00' },
        { categoria_id: 'i', padre_id: null, tipo: 'ingreso', total: '999.00' },
      ],
      [{ categoria_id: 'a', padre_id: null, tipo: 'gasto', total: '75.25' }],
    );
    expect(r).toEqual([
      { categoria_id: 'b', total: '300.00', anterior: '0.00' },
      { categoria_id: 'a', total: '150.50', anterior: '75.25' },
    ]);
  });
  it('la variación dice si sube, baja o es nueva', () => {
    expect(variacion('120.00', '100.00')).toEqual({ direccion: 'sube', pct: 20 });
    expect(variacion('50.00', '100.00')).toEqual({ direccion: 'baja', pct: 50 });
    expect(variacion('100.20', '100.00')).toEqual({ direccion: 'igual', pct: 0 });
    expect(variacion('10.00', '0')).toEqual({ direccion: 'nuevo', pct: null });
    expect(fraseVariacion({ direccion: 'sube', pct: 20 }, 'el mes pasado')).toBe(
      '20 % más que el mes pasado.',
    );
  });
});

describe('fin de mes', () => {
  const base = {
    saldo: '10000.00',
    hoy: '2027-01-21',
    monedaBase: 'DOP',
    ingresosDelMes: '15000.00',
    gastosDelMes: '12000.00',
  };

  it('reparte el ingreso pendiente en el cobro y el gasto promedio en los días que faltan', () => {
    const r = finDeMes({
      ...base,
      eventos: [
        { fecha: '2027-01-30', tipo: 'cobro', titulo: 'Cobro', monto: null, moneda: 'DOP' },
        {
          fecha: '2027-01-25',
          tipo: 'recurrente',
          titulo: 'Luz',
          monto: '-2000.00',
          moneda: 'DOP',
        },
        {
          fecha: '2027-02-02',
          tipo: 'recurrente',
          titulo: 'Fuera',
          monto: '-999.00',
          moneda: 'DOP',
        },
      ],
      ingresoEsperadoMes: '30000.00',
      gastoPromedio: '24000.00',
    });
    expect(r.ingresoPendiente).toBe('15000.00');
    expect(r.comprometido).toBe('-2000.00');
    // 24000 − 12000 ya gastado − 2000 programado = 10000 entre 10 días.
    expect(r.gastoEstimado).toBe('10000.00');
    expect(r.diasRestantes).toBe(10);
    // 10000 + 15000 − 2000 − 10000
    expect(r.final).toBe('13000.00');
    expect(r.puntos).toHaveLength(11);
    expect(r.quedaNegativo).toBe(false);
  });

  it('no espera más que los cobros que quedan en el mes', () => {
    const cobro = { tipo: 'cobro', titulo: 'Cobro', monto: null, moneda: 'DOP' };
    const e = {
      ...base,
      hoy: '2027-01-29',
      ingresosDelMes: '0.00',
      gastosDelMes: '0.00',
      gastoPromedio: '0.00',
      ingresoEsperadoMes: '30000.00',
      cobrosPorMes: 2,
    };
    const r = finDeMes({ ...e, eventos: [{ ...cobro, fecha: '2027-01-30' }] });
    expect(r.ingresoPendiente).toBe('15000.00');
    expect(r.final).toBe('25000.00');
    // Pasó el último cobro del mes: ya no se espera nada.
    expect(finDeMes({ ...e, eventos: [] }).ingresoPendiente).toBe('0.00');
  });

  it('dice cuánto toca en cada cobro', () => {
    expect(montoPorCobro('35000.00', 'quincenal')).toBe('17500.00');
    expect(montoPorCobro('35000.00', 'irregular')).toBeNull();
    expect(montoPorCobro(null, 'mensual')).toBeNull();
  });

  it('detecta si el saldo baja de cero antes del cobro', () => {
    const r = finDeMes({
      ...base,
      saldo: '1000.00',
      eventos: [
        {
          fecha: '2027-01-22',
          tipo: 'cuota_prestamo',
          titulo: 'Préstamo',
          monto: '-3000',
          moneda: 'DOP',
        },
        { fecha: '2027-01-30', tipo: 'cobro', titulo: 'Cobro', monto: null, moneda: 'DOP' },
      ],
      ingresoEsperadoMes: '20000.00',
      gastoPromedio: '0',
    });
    expect(r.quedaNegativo).toBe(true);
    expect(r.fechaMinimo).toBe('2027-01-22');
    expect(r.minimo).toBe('-2000.00');
    expect(r.final).toBe('3000.00');
  });

  it('convierte eventos en otra moneda con la tasa y omite los que no tienen tasa', () => {
    const r = finDeMes({
      ...base,
      eventos: [
        {
          fecha: '2027-01-22',
          tipo: 'recurrente',
          titulo: 'Netflix',
          monto: '-10.00',
          moneda: 'USD',
        },
        { fecha: '2027-01-23', tipo: 'recurrente', titulo: 'Otra', monto: '-10.00', moneda: 'EUR' },
      ],
      tasas: { USD: '60.5' },
      ingresoEsperadoMes: null,
      gastoPromedio: '0',
    });
    expect(r.comprometido).toBe('-605.00');
    expect(r.final).toBe('9395.00');
  });

  it('el último día del mes no reparte gasto estimado', () => {
    const r = finDeMes({
      ...base,
      hoy: '2027-01-31',
      eventos: [],
      ingresoEsperadoMes: null,
      gastoPromedio: '50000',
    });
    expect(r.diasRestantes).toBe(0);
    expect(r.gastoEstimado).toBe('0.00');
    expect(r.final).toBe('10000.00');
  });
});

describe('ingreso esperado y tasas', () => {
  it('prefiere el presupuesto, luego el salario y luego el promedio', () => {
    expect(ingresoEsperado('100', '200', '300')).toEqual({ monto: '100', fuente: 'presupuesto' });
    expect(ingresoEsperado(null, '200', '300')).toEqual({ monto: '200', fuente: 'salario' });
    expect(ingresoEsperado('0', null, '300.00')).toEqual({ monto: '300.00', fuente: 'promedio' });
    expect(ingresoEsperado(null, null, '0.00')).toEqual({ monto: null, fuente: null });
  });
  it('toma la tasa más reciente de cada moneda', () => {
    expect(
      tasasVigentes([
        { moneda: 'USD', fecha: '2027-01-02', tasa: '60' },
        { moneda: 'USD', fecha: '2027-01-10', tasa: '61' },
        { moneda: 'EUR', fecha: '2027-01-01', tasa: '66' },
      ]),
    ).toEqual({ USD: '61', EUR: '66' });
  });
});

describe('sueldo neto RD', () => {
  const filas = [
    {
      clave: 'isr_escala',
      valor: [
        { desde: '0', hasta: '416220.00', fijo: '0', tasa: '0' },
        { desde: '416220.01', hasta: '624329.00', fijo: '0', tasa: '15' },
        { desde: '624329.01', hasta: '867123.00', fijo: '31216.00', tasa: '20' },
        { desde: '867123.01', hasta: null, fijo: '79776.00', tasa: '25' },
      ],
    },
    { clave: 'afp_empleado_pct', valor: '2.87' },
    { clave: 'sfs_empleado_pct', valor: '3.04' },
  ];
  it('lee los parámetros de la base', () => {
    const p = leerParametros(filas);
    expect(p?.afp).toBe(2.87);
    expect(p?.escala).toHaveLength(4);
    expect(leerParametros([])).toBeNull();
  });
  it('calcula AFP, SFS, ISR, neto y quincena', () => {
    const r = calcularSueldo('50000.00', leerParametros(filas)!);
    expect(r.afp).toBe('1435.00');
    expect(r.sfs).toBe('1520.00');
    // Anual: (50000 − 2955) × 12 = 564540; ISR = (564540 − 416220) × 15 % / 12
    expect(r.isr).toBe('1854.00');
    expect(r.neto).toBe('45191.00');
    expect(r.quincena).toBe('22595.50');
    expect(r.descuentos).toBe('4809.00');
  });
  it('aplica los topes de la TSS que trae la base', () => {
    const p = leerParametros([
      ...filas,
      { clave: 'afp_tope_mensual', valor: '464460.00' },
      { clave: 'sfs_tope_mensual', valor: '232230.00' },
    ])!;
    expect(p.topes).toEqual({ afp: '464460.00', sfs: '232230.00' });
    expect(calcularSueldo('500000', p)).toMatchObject({ afp: '13330.00', sfs: '7059.79' });
    expect(leerParametros(filas)?.topes).toEqual({ afp: null, sfs: null });
  });
  it('sin ISR por debajo del mínimo exento', () => {
    const r = calcularSueldo('25000', leerParametros(filas)!);
    expect(r.isr).toBe('0.00');
  });
});

describe('sin datos no se promete nada', () => {
  const vacio = {
    saldo: '0.00',
    ingreso: null,
    gastoPromedio: '0.00',
    gastosDelMes: '0.00',
    comprometido: '0.00',
  };
  it('una cuenta nueva dice qué le falta, no que llega a fin de mes', () => {
    expect(faltaParaSaber(vacio)).toEqual(['ingreso', 'saldo', 'gastos']);
  });
  it('con dinero pero sin gastos, faltan los gastos', () => {
    expect(faltaParaSaber({ ...vacio, saldo: '5000.00', ingreso: '100.00' })).toEqual(['gastos']);
  });
  it('con dinero y gastos ya se puede decir', () => {
    expect(faltaParaSaber({ ...vacio, saldo: '5000.00', gastosDelMes: '10.00' })).toBeNull();
  });
});

describe('el mapa de tus días', () => {
  it('trae el mes entero, suma por día y marca lo que falta', () => {
    const d = gastoPorDia(
      [
        { tipo: 'gasto', fecha: '2026-12-03', base: '100.00' },
        { tipo: 'gasto', fecha: '2026-12-03', base: '-50.00' },
        { tipo: 'ingreso', fecha: '2026-12-04', base: '900.00' },
        { tipo: 'gasto', fecha: '2026-11-30', base: '70.00' },
      ],
      '2026-12-10',
    );
    expect(d).toHaveLength(31);
    expect(d[2]).toEqual({ fecha: '2026-12-03', valor: '150.00', futuro: false });
    expect(d[3]!.valor).toBe('0.00');
    expect(d[9]!.futuro).toBe(false);
    expect(d[10]!.futuro).toBe(true);
  });
});
