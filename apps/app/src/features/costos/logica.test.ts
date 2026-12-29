import { describe, expect, it } from 'vitest';

import type { Hecho } from '../historia/datos';
import { buscarCostos, consejos, resumir, tipoDeCosto } from './logica';

describe('qué cobra el banco', () => {
  it.each([
    ['COM. RETIRO ATH OTRO BANCO', 'comision'],
    ['CARGO MENSUAL MANEJO DE CUENTA', 'comision'],
    ['IMPUESTO 0.15% LEY 288-04', 'impuesto'],
    ['COBRO IMP. TRANSF. DGII', 'impuesto'],
    ['COBRO 0.20%', 'impuesto'],
    ['0.20% DGII', 'impuesto'],
    ['COBRO .20 %', 'impuesto'],
    ['IMP 0.2% TRANSFERENCIA', 'impuesto'],
    ['COBRO 0,20% LEY 30-26', 'impuesto'],
    ['0.15% DGII', 'impuesto'],
    ['CARGO POR MORA', 'mora'],
    ['INTERESES POR FINANCIAMIENTO', 'interes'],
    ['SEGURO PROTECCION TARJETA', 'seguro'],
  ])('%s → %s', (texto, tipo) => expect(tipoDeCosto(texto)).toBe(tipo));

  it.each([
    'FARMACIA MORALES',
    'SEGUROS UNIVERSAL',
    'AMORA RESTAURANT BAR',
    'SUPERMERCADO NACIONAL',
    'CARGO EXPRESS COURIER',
    // Montos y medidas que terminan en .15 o .20 no son el impuesto.
    'PIZZERIA 3.15',
    'PARADA KM 10.20',
    'GASOLINA 5.20 GALONES',
    'OFERTA 20% TIENDA',
  ])('%s es una compra', (texto) => expect(tipoDeCosto(texto)).toBeNull());

  const h = (x: Partial<Hecho>): Hecho => ({
    id: 'x',
    tipo: 'gasto',
    fecha: '2026-12-01',
    nombre: '',
    importe: '-10.00',
    base: '-10.00',
    cuentaId: 'banco',
    otraCuentaId: null,
    categorias: [],
    recurrenteId: null,
    ...x,
  });

  it('suma cargos, resta devoluciones y separa el interés de los préstamos', () => {
    const costos = buscarCostos(
      [
        h({ nombre: 'COMISION POR RETIRO', base: '-100.00' }),
        h({ nombre: 'REVERSO COMISION POR RETIRO', tipo: 'ingreso', base: '100.00' }),
        h({ nombre: 'IMPUESTO 0.15%', base: '-7.50', fecha: '2026-11-20' }),
        h({
          tipo: 'pago_deuda',
          nombre: 'Cuota',
          otraCuentaId: 'prestamo',
          categorias: [{ id: 'int', base: '1250.00' }],
        }),
        h({ nombre: 'COMISION', cuentaId: 'efectivo' }),
        h({ nombre: 'INTERESES GANADOS', tipo: 'ingreso', base: '40.00' }),
      ],
      'int',
      (c) => c !== 'efectivo',
    );
    const r = resumir(costos, ['2026-11-01', '2026-12-01']);
    expect(r.total).toBe('1257.50');
    expect(r.porTipo[0]).toEqual({ tipo: 'interes', total: '1250.00', veces: 1 });
    expect(r.porCuenta[0]).toEqual({ cuentaId: 'prestamo', total: '1250.00' });
    expect(r.porMes).toEqual([
      { mes: '2026-11-01', total: '7.50' },
      { mes: '2026-12-01', total: '1250.00' },
    ]);
    expect(consejos(costos).map((c) => c.titulo)).toContain('Paga la tarjeta completa');
  });
});
