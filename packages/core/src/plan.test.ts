import { describe, expect, it } from 'vitest';
import {
  calendarioSan,
  estadoMeta,
  parametrosDelAnio,
  quienDebe,
  regalia,
  repartir,
  sueldoNeto,
} from './plan';

describe('metas', () => {
  it('en riesgo, a tiempo y completada', () => {
    const base = {
      objetivo: '12000',
      creada: '2027-01-01',
      fechaObjetivo: '2027-12-31',
      hoy: '2027-07-01',
    };
    expect(estadoMeta({ ...base, apartado: '1000' }).estado).toBe('en_riesgo');
    expect(estadoMeta({ ...base, apartado: '6000' }).estado).toBe('a_tiempo');
    expect(estadoMeta({ ...base, apartado: '9000' }).estado).toBe('adelantada');
    expect(estadoMeta({ ...base, apartado: '12000' }).estado).toBe('completada');
    expect(estadoMeta({ ...base, apartado: '6000' }).aportePorPeriodo).toBe('1000.00');
  });
});

describe('reparto', () => {
  it('no pierde centavos', () => {
    const r = repartir('35000.01');
    expect(r).toEqual({ fijos: '17500.01', flexibles: '10500.00', metas: '7000.00' });
  });
});

describe('SAN', () => {
  it('calendario y quién debe', () => {
    const rondas = calendarioSan('2027-01-15', 'quincenal', 4);
    expect(rondas.map((r) => r.fecha)).toEqual([
      '2027-01-15',
      '2027-01-30',
      '2027-02-15',
      '2027-02-28',
    ]);
    const extra = calendarioSan('2027-01-15', 'quincenal', 4, 'primera');
    expect(extra.map((r) => r.recibe)).toEqual([0, 1, 2, 3, 4]);
    expect(extra[1]?.fecha).toBe('2027-01-30');
    expect(calendarioSan('2027-01-15', 'quincenal', 4, 'ultima').at(-1)?.recibe).toBe(0);
    // Quien organiza no se debe a sí mismo su ronda; los demás sí.
    expect(quienDebe(extra, 2, [], '2027-01-15', 1)).toEqual([{ turno: 2, rondas: [1] }]);
    const debe = quienDebe(
      rondas,
      4,
      [
        { ronda: 1, turno: 1 },
        { ronda: 1, turno: 2 },
        { ronda: 1, turno: 3 },
        { ronda: 1, turno: 4 },
        { ronda: 2, turno: 1 },
      ],
      '2027-02-01',
    );
    expect(debe).toEqual([
      { turno: 2, rondas: [2] },
      { turno: 3, rondas: [2] },
      { turno: 4, rondas: [2] },
    ]);
  });
});

describe('RD', () => {
  const escala = [
    { desde: '0', hasta: '416220.00', fijo: '0', tasa: '0' },
    { desde: '416220.01', hasta: '624329.00', fijo: '0', tasa: '15' },
    { desde: '624329.01', hasta: '867123.00', fijo: '31216.00', tasa: '20' },
    { desde: '867123.01', hasta: null, fijo: '79776.00', tasa: '25' },
  ];
  it('regalía proporcional', () => {
    expect(regalia('30000')).toBe('30000.00');
    expect(regalia('30000', 6)).toBe('15000.00');
  });
  it('sueldo exento de ISR', () => {
    const r = sueldoNeto('30000', escala, 2.87, 3.04);
    expect(r).toEqual({
      bruto: '30000.00',
      afp: '861.00',
      sfs: '912.00',
      isr: '0.00',
      neto: '28227.00',
    });
  });
  it('sueldo con ISR del 15 %', () => {
    const r = sueldoNeto('50000', escala, 2.87, 3.04);
    // anual gravado = (50000 − 1435 − 1520) × 12 = 564,540; ISR = (564,540 − 416,220) × 15 % / 12
    expect(r.isr).toBe('1854.00');
  });
  // Ley 30-26, art. 10: la escala que rige desde el ejercicio fiscal 2027.
  const escala2027 = [
    { desde: '0', hasta: '480000.00', fijo: '0', tasa: '0' },
    { desde: '480000.01', hasta: '685000.00', fijo: '0', tasa: '15' },
    { desde: '685000.01', hasta: '910000.00', fijo: '30750.00', tasa: '20' },
    { desde: '910000.01', hasta: '4800000.00', fijo: '75750.00', tasa: '25' },
    { desde: '4800000.01', hasta: null, fijo: '1048250.00', tasa: '27' },
  ];
  const topes = { afp: '464460.00', sfs: '232230.00' };
  it('50,000 al mes en 2027 paga 1,056.75 de ISR', () => {
    expect(sueldoNeto('50000', escala2027, 2.87, 3.04, topes).isr).toBe('1056.75');
  });
  it('por encima del tope, la AFP y el SFS dejan de subir', () => {
    // El SFS se topa en 10 salarios mínimos y la AFP en 20.
    const a = sueldoNeto('300000', escala2027, 2.87, 3.04, topes);
    expect([a.afp, a.sfs]).toEqual(['8610.00', '7059.79']);
    const b = sueldoNeto('600000', escala2027, 2.87, 3.04, topes);
    expect([b.afp, b.sfs]).toEqual(['13330.00', '7059.79']);
    // (600000 − 13330.00 − 7059.79) × 12 = 6,955,322.52, en el tramo del 27 %: (1,048,250 + 581,937.08) / 12.
    expect(b.isr).toBe('135848.92');
  });
  it('justo en el tope se cotiza por todo', () => {
    expect(sueldoNeto('232230', escala2027, 2.87, 3.04, topes).sfs).toBe('7059.79');
  });
  it('los tramos encajan: cruzar un límite no da saltos', () => {
    for (const k of [480000, 685000, 910000, 4800000]) {
      const de = (x: number) => Number(sueldoNeto((x / 12).toFixed(2), escala2027, 0, 0).isr);
      expect(Math.abs(de(k + 12) - de(k - 12))).toBeLessThan(1);
    }
  });
  it('cada dato sale del año más nuevo que lo tenga', () => {
    const r = parametrosDelAnio([
      { anio: 2026, clave: 'isr_escala', valor: 'vieja', fuente: null },
      { anio: 2027, clave: 'isr_escala', valor: 'nueva', fuente: null },
      { anio: 2026, clave: 'afp_empleado_pct', valor: '2.87', fuente: null },
    ]);
    expect(r.anio).toBe(2027);
    expect(r.filas.map((x) => x.valor)).toEqual(['nueva', '2.87']);
  });
});
