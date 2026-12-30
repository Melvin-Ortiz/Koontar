import { describe, expect, it } from 'vitest';

import {
  aporteMensual,
  cuerpoSan,
  inicioDesde,
  fechaLimite,
  finPeriodo,
  gastoMensualTipico,
  inicioPeriodo,
  mesesTrabajados,
  montoTurno,
  moverPeriodo,
  nombrePeriodo,
  porAsignar,
  promedio,
  tipoMeta,
  totalLinea,
  turnosANombrar,
  validarMeta,
  misRondas,
  montoOrganizador,
  rondaPorPagar,
  validarSan,
  type FormularioSan,
} from './logica';

describe('periodos', () => {
  it('se mueven entre meses y años', () => {
    expect(moverPeriodo('2027-01', -1)).toBe('2026-12');
    expect(moverPeriodo('2026-12', 1)).toBe('2027-01');
    expect(inicioPeriodo('2027-02')).toBe('2027-02-01');
    expect(finPeriodo('2028-02')).toBe('2028-02-29');
    expect(nombrePeriodo('2027-03')).toBe('Marzo 2027');
  });
});

describe('presupuesto', () => {
  it('por asignar usa el ingreso esperado si existe', () => {
    expect(porAsignar('50000.00', '42000.50', '-100.00')).toBe('7999.50');
    expect(porAsignar(null, '42000.50', '-100.00')).toBe('-100.00');
    expect(porAsignar('1000', '1500', '0')).toBe('-500.00');
  });
  it('suma asignado y arrastre sin floats', () => {
    expect(totalLinea('0.10', '0.20')).toBe('0.30');
    expect(totalLinea('500.00', '-650.25')).toBe('-150.25');
  });
  it('promedia en centavos', () => {
    expect(promedio(['100.00', '200.00', '300.01'])).toBe('200.00');
    expect(promedio([])).toBe('0.00');
  });
  it('el gasto típico ignora el mes en curso y los meses sin gastos', () => {
    const serie = [
      { mes: '2026-10-01', gastos: '0' },
      { mes: '2026-11-01', gastos: '30000.00' },
      { mes: '2026-12-01', gastos: '40000.00' },
      { mes: '2027-01-01', gastos: '999999.00' },
    ];
    expect(gastoMensualTipico(serie, '2027-01-10')).toBe('35000.00');
    expect(gastoMensualTipico([{ mes: '2027-01-01', gastos: '10' }], '2027-01-10')).toBeNull();
  });
});

describe('metas', () => {
  it('interpreta el tipo recibido por la ruta', () => {
    expect(tipoMeta('viaje')).toBe('viaje');
    expect(tipoMeta('raro')).toBe('otro');
    expect(tipoMeta(undefined)).toBe('otro');
  });
  it('calcula la fecha límite de los atajos', () => {
    expect(fechaLimite('ninguna', '', '2027-01-15')).toBeNull();
    expect(fechaLimite('6', '', '2027-01-31')).toBe('2027-07-31');
    expect(fechaLimite('otra', '2027-05-01', '2027-01-15')).toBe('2027-05-01');
    expect(fechaLimite('otra', '05/01/2027', '2027-01-15')).toBeNull();
  });
  it('valida el formulario', () => {
    const hoy = '2027-01-15';
    expect(validarMeta({ nombre: '', objetivo: '', fecha: null }, hoy)).toEqual({
      nombre: 'Ponle un nombre a tu meta.',
      objetivo: 'Escribe cuánto quieres juntar.',
    });
    expect(
      validarMeta({ nombre: 'Viaje', objetivo: '50,000', fecha: '2027-01-10' }, hoy).fecha,
    ).toBeDefined();
    expect(
      validarMeta(
        { nombre: 'Viaje', objetivo: '50000', fecha: '2027-06-01', inicial: '60000' },
        hoy,
      ).inicial,
    ).toBeDefined();
    expect(
      validarMeta(
        { nombre: 'Viaje', objetivo: '50000', fecha: '2027-06-01', inicial: '5000' },
        hoy,
      ),
    ).toEqual({});
  });
  it('sugiere el aporte mensual', () => {
    expect(aporteMensual('60000', '0', '2027-07-15', '2027-01-15', '2027-01-15')).toBe('10000.00');
    expect(aporteMensual('60000', '0', null, '2027-01-15', '2027-01-15')).toBeNull();
  });
});

describe('SAN', () => {
  const f: FormularioSan = {
    nombre: 'SAN de la oficina',
    cuota: '5,000',
    frecuencia: 'quincenal',
    fechaInicio: '2027-01-15',
    participantes: 4,
    miTurno: 2,
    organizo: false,
    extra: null,
    nombres: ['Ana', '', ' Luis '],
    empezado: null,
    pagadas: null,
    recibido: true,
    cobrada: true,
  };
  const hoy = '2027-01-10';
  it('valida y arma el cuerpo de crear_san', () => {
    expect(validarSan(f, hoy)).toEqual({});
    expect(validarSan({ ...f, miTurno: null }, hoy).miTurno).toBeDefined();
    expect(validarSan({ ...f, miTurno: null, organizo: true }, hoy)).toEqual({});
    expect(validarSan({ ...f, participantes: 1 }, hoy).participantes).toBeDefined();
    const c = cuerpoSan(f, 'e1', hoy);
    expect(c.cuota).toBe('5000.00');
    expect(c.nombres).toEqual(['Ana', '', 'Luis', '']);
    expect(c.ronda_extra).toBe(null);
  });
  it('un SAN que ya va por la mitad sigue desde ahí', () => {
    const g = {
      ...f,
      participantes: 10,
      miTurno: 3,
      empezado: { van: '4', proxima: '2027-03-15' },
    };
    // 15 mar, 28 feb, 15 feb, 30 ene, 15 ene.
    expect(inicioDesde('2027-03-15', 'quincenal', 4)).toBe('2027-01-15');
    expect(inicioDesde('2027-03-15', 'mensual', 4)).toBe('2026-11-15');
    expect(inicioDesde('2027-03-15', 'semanal', 4)).toBe('2027-02-15');
    expect(validarSan(g, '2027-03-05')).toEqual({});
    expect(cuerpoSan(g, 'e1', '2027-03-05')).toMatchObject({
      fecha_inicio: '2027-01-15',
      van: 4,
      pagadas: 4,
      recibido: true,
      cobrada: false,
    });
    expect(cuerpoSan({ ...g, pagadas: '2', miTurno: 9 }, 'e1', '2027-03-05')).toMatchObject({
      pagadas: 2,
      recibido: false,
    });
    expect(
      validarSan({ ...g, empezado: { van: '10', proxima: '2027-03-15' } }, hoy).van,
    ).toBeDefined();
    // La cuarta ronda es hoy mismo y ya la contó.
    expect(cuerpoSan(g, 'e1', '2027-02-28').van).toBe(4);
    expect(cuerpoSan(f, 'e1', hoy)).not.toHaveProperty('van');
  });
  it('con ronda del organizador hay un pago más, y la suya no la paga quien organiza', () => {
    const socio = misRondas('2027-01-15', 'quincenal', 10, 3, [], '2027-01-01', 'primera');
    expect(socio).toHaveLength(11);
    expect(socio.filter((r) => r.estado === 'pendiente')).toHaveLength(11);
    expect(socio.find((r) => r.recibe === 3)?.ronda).toBe(4);
    const dueno = misRondas('2027-01-15', 'quincenal', 10, 3, [], '2027-01-01', 'ultima', true);
    expect(dueno.at(-1)?.estado).toBe('mia');
    expect(rondaPorPagar(dueno)).toBe(1);
    expect(montoOrganizador('5000', 10, 3)).toBe('45000.00');
    expect(montoOrganizador('5000', 10, null)).toBe('50000.00');
  });
  it('lo que se recibe es la cuota por los participantes', () => {
    expect(montoTurno('5000.00', 4)).toBe('20000.00');
  });
  it('marca mis rondas pagadas, vencidas y pendientes', () => {
    const r = misRondas(
      '2027-01-15',
      'quincenal',
      4,
      2,
      [
        { ronda: 1, turno: 2 },
        { ronda: 1, turno: 1 },
      ],
      '2027-02-01',
    );
    expect(r.map((x) => x.estado)).toEqual(['pagada', 'vencida', 'pendiente', 'pendiente']);
    expect(r[0]!.pagadosRonda).toBe(2);
    expect(rondaPorPagar(r)).toBe(2);
  });
});

describe('regalía', () => {
  it('cuenta los meses trabajados en el año', () => {
    expect(mesesTrabajados('2020-05-01', '2027-12-31')).toBe(12);
    expect(mesesTrabajados('2027-03-16', '2027-12-31')).toBe(9.52);
    expect(mesesTrabajados('2027-12-01', '2027-12-31')).toBe(1);
    expect(mesesTrabajados('2027-07-01', '2027-09-30')).toBe(3);
    expect(mesesTrabajados('2028-01-01', '2027-12-31')).toBe(0);
  });
});

describe('nombres de un SAN nuevo', () => {
  const san = { participantes: 10, miTurno: 1, nombres: [] as string[] };
  it('empieza pidiendo uno solo, y aparece el siguiente al escribirlo', () => {
    expect(turnosANombrar(san, false)).toEqual([2]);
    expect(turnosANombrar({ ...san, nombres: ['', 'Rosa'] }, false)).toEqual([2, 3]);
  });
  it('los ya escritos no se esconden y todos salen si se piden', () => {
    expect(turnosANombrar({ ...san, nombres: ['', '', '', '', 'Luis'] }, false)).toEqual([
      2, 3, 4, 5, 6,
    ]);
    expect(turnosANombrar(san, true)).toHaveLength(9);
  });
});
