import { describe, expect, it } from 'vitest';

import {
  aFiltros,
  aFilaRecurrente,
  agruparPorDia,
  alMes,
  contarFiltros,
  FILTROS_VACIOS,
  fechasDeRango,
  loQueViene,
  montoEnCuenta,
  partirCuota,
  proximaDesde,
  resumir,
  terminado,
  validarRecurrente,
  type FormRecurrente,
} from './logica';

const p = (cuenta_id: string, importe: string) => ({ cuenta_id, importe, importe_base: importe });

describe('resumir un movimiento', () => {
  it('gasto e ingreso', () => {
    expect(resumir({ tipo: 'gasto', partidas: [p('a', '-350.00')] })).toMatchObject({
      monto: '350.00',
      sentido: 'salida',
      origen: 'a',
    });
    expect(resumir({ tipo: 'ingreso', partidas: [p('a', '25000.00')] })).toMatchObject({
      monto: '25000.00',
      sentido: 'entrada',
    });
  });
  it('transferencia entre monedas: origen, destino y lo que llegó', () => {
    expect(
      resumir({ tipo: 'transferencia', partidas: [p('usd', '100.00'), p('dop', '-6050.00')] }),
    ).toEqual({
      monto: '6050.00',
      sentido: 'neutro',
      origen: 'dop',
      destino: 'usd',
      montoDestino: '100.00',
    });
  });
  it('ajuste según el signo', () => {
    expect(resumir({ tipo: 'ajuste', partidas: [p('a', '-10.00')] }).sentido).toBe('salida');
    expect(resumir({ tipo: 'ajuste', partidas: [p('a', '10.00')] }).sentido).toBe('entrada');
  });
  it('monto en una cuenta', () => {
    expect(montoEnCuenta({ partidas: [p('a', '-5.5')] }, 'a')).toBe('-5.50');
    expect(montoEnCuenta({ partidas: [p('a', '-5.5')] }, 'b')).toBeNull();
  });
});

describe('agrupar por día', () => {
  it('respeta el orden y junta días seguidos', () => {
    const g = agruparPorDia([
      { fecha: '2027-01-03', id: 1 },
      { fecha: '2027-01-03', id: 2 },
      { fecha: '2027-01-02', id: 3 },
    ]);
    expect(g.map((d) => [d.fecha, d.filas.length])).toEqual([
      ['2027-01-03', 2],
      ['2027-01-02', 1],
    ]);
  });
});

describe('filtros', () => {
  it('rangos de fecha', () => {
    expect(fechasDeRango('mes', '2027-03-15')).toEqual({
      desde: '2027-03-01',
      hasta: '2027-03-31',
    });
    expect(fechasDeRango('mes_pasado', '2027-03-31')).toEqual({
      desde: '2027-02-01',
      hasta: '2027-02-28',
    });
    expect(fechasDeRango('30', '2027-03-30')).toEqual({ desde: '2027-03-01', hasta: '2027-03-30' });
    expect(fechasDeRango('anio', '2027-03-30')).toEqual({
      desde: '2027-01-01',
      hasta: '2027-12-31',
    });
  });
  it('al servidor solo va lo puesto, y las fechas mal escritas se ignoran', () => {
    expect(aFiltros(FILTROS_VACIOS, '  ', '2027-03-15', 'todos')).toEqual({});
    expect(
      aFiltros(
        {
          ...FILTROS_VACIOS,
          tipos: ['ingreso', 'gasto'],
          cuenta: 'c',
          rango: 'otro',
          desde: '2027-01-01',
          hasta: '2027-1-5',
        },
        'colmado',
        '2027-03-15',
        'papelera',
      ),
    ).toEqual({
      texto: 'colmado',
      tipos: ['gasto', 'ingreso'],
      cuenta_id: 'c',
      desde: '2027-01-01',
      papelera: true,
    });
    expect(contarFiltros({ ...FILTROS_VACIOS, tipos: ['gasto'], rango: 'mes' })).toBe(2);
  });
});

describe('pagos programados', () => {
  const base: FormRecurrente = {
    tipo: 'gasto',
    descripcion: 'Luz',
    monto: '1,800',
    cuentaId: 'c',
    destinoId: null,
    categoriaId: 'k',
    frecuencia: 'mensual',
    proxima: '2027-02-05',
    hasta: '',
  };
  it('valida lo necesario', () => {
    expect(validarRecurrente(base)).toEqual({});
    expect(
      Object.keys(
        validarRecurrente({
          ...base,
          descripcion: ' ',
          monto: '0',
          cuentaId: null,
          proxima: '5/2/2027',
        }),
      ).sort(),
    ).toEqual(['cuenta', 'descripcion', 'monto', 'proxima']);
    expect(
      validarRecurrente({ ...base, tipo: 'transferencia', destinoId: 'c' }).destino,
    ).toBeDefined();
    expect(validarRecurrente({ ...base, hasta: '2027-01-01' }).hasta).toBeDefined();
  });
  it('arma la fila de la tabla', () => {
    expect(aFilaRecurrente(base)).toMatchObject({
      monto: '1800.00',
      categoria_id: 'k',
      cuenta_destino_id: null,
      hasta: null,
    });
    expect(aFilaRecurrente({ ...base, tipo: 'pago_deuda', destinoId: 'd' })).toMatchObject({
      categoria_id: null,
      cuenta_destino_id: 'd',
    });
  });
  it('terminado solo cuando la fecha final ya pasó', () => {
    expect(terminado({ activo: false, hasta: '2027-01-31', proxima_fecha: '2027-02-05' })).toBe(
      true,
    );
    expect(terminado({ activo: false, hasta: null, proxima_fecha: '2027-02-05' })).toBe(false);
  });
  it('al reanudar, la próxima fecha salta a hoy o después', () => {
    expect(proximaDesde('2026-11-05', 'mensual', '2027-01-10')).toBe('2027-02-05');
    expect(proximaDesde('2027-01-10', 'mensual', '2027-01-10')).toBe('2027-01-10');
    expect(proximaDesde('2027-01-01', 'semanal', '2027-01-10')).toBe('2027-01-15');
    // El 31 no se queda en 28 por pasar por febrero.
    expect(proximaDesde('2027-01-31', 'mensual', '2027-03-15')).toBe('2027-03-31');
    expect(proximaDesde('2027-02-28', 'mensual', '2027-03-15', 31)).toBe('2027-03-31');
  });
});

describe('partirCuota', () => {
  it('pone el nombre del SAN arriba y la cuota debajo', () => {
    expect(partirCuota('Cuota 1 · SAN de la oficina')).toEqual({
      titulo: 'SAN de la oficina',
      cuota: 'Cuota 1',
    });
    expect(partirCuota('Colmado Don Pedro')).toEqual({ titulo: 'Colmado Don Pedro' });
  });
});

describe('los pagos programados en un mes', () => {
  it('lleva cada frecuencia a lo que pesa al mes', () => {
    expect(alMes('120.00', 'semanal')).toBe('520.00');
    expect(alMes('42500.00', 'quincenal')).toBe('85000.00');
    expect(alMes('695.00', 'mensual')).toBe('695.00');
    expect(alMes('1200.00', 'anual')).toBe('100.00');
  });
  it('pone en orden lo que viene, y respeta la pausa y el final', () => {
    const r = (
      id: string,
      proxima_fecha: string,
      frecuencia: 'semanal' | 'mensual',
      mas: { activo?: boolean; hasta?: string } = {},
    ) => ({ id, proxima_fecha, frecuencia, activo: true, hasta: null, dia: null, ...mas });
    const viene = loQueViene(
      [
        r('luz', '2027-01-20', 'mensual'),
        r('pausa', '2027-01-02', 'mensual', { activo: false }),
        r('clase', '2027-01-04', 'semanal', { hasta: '2027-01-12' }),
        r('atrasado', '2026-12-29', 'mensual'),
      ],
      '2026-12-31',
    );
    expect(viene.map((x) => [x.r.id, x.fecha])).toEqual([
      ['atrasado', '2026-12-31'],
      ['clase', '2027-01-04'],
      ['clase', '2027-01-11'],
      ['luz', '2027-01-20'],
      ['atrasado', '2027-01-29'],
    ]);
  });
});
