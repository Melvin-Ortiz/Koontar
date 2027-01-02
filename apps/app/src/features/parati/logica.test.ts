import { describe, expect, it } from 'vitest';

import type { Hecho } from '../historia/datos';
import { fueraDeLoNormal, gastadoEntre, hacerFichas, type DatosParaTi } from './logica';

let n = 0;
const g = (fecha: string, monto: string, categoria = 'salidas', x: Partial<Hecho> = {}): Hecho => ({
  id: `m${++n}`,
  tipo: 'gasto',
  fecha,
  nombre: 'Demo',
  importe: `-${monto}`,
  base: `-${monto}`,
  cuentaId: 'a',
  otraCuentaId: null,
  categorias: [{ id: categoria, base: monto }],
  recurrenteId: null,
  ...x,
});
const datos = (x: Partial<DatosParaTi> = {}): DatosParaTi => ({
  hoy: '2026-12-24',
  historia: [],
  cobros: [],
  costos: [],
  categorias: [{ id: 'salidas', nombre: 'Salidas', sistema: null }],
  tarjetas: [],
  correos: 0,
  monedaDe: () => 'DOP',
  dinero: (m) => `RD$ ${m}`,
  ...x,
});

describe('para ti', () => {
  it('sin nada que decir, no dice nada', () => expect(hacerFichas(datos())).toEqual([]));

  it('compara el mes hasta el mismo día, no contra el mes entero', () => {
    const h = [
      ...['2026-09-10', '2026-10-10', '2026-11-10'].map((f) => g(f, '1000.00')),
      // Esto fue después del 24: no cuenta para comparar.
      g('2026-11-28', '9000.00'),
      g('2026-12-10', '2500.00'),
    ];
    expect(fueraDeLoNormal(h, '2026-12-24')).toEqual({
      categoriaId: 'salidas',
      ahora: '2500.00',
      normal: '1000.00',
    });
    expect(fueraDeLoNormal(h, '2026-12-05')).toBeNull();
    expect(fueraDeLoNormal([g('2026-12-10', '2500.00')], '2026-12-24')).toBeNull();
  });

  it('los pases y pagos de deuda no son gasto', () => {
    const h = [
      g('2026-12-10', '100.00'),
      g('2026-12-10', '900.00', 'x', { tipo: 'transferencia' }),
    ];
    expect(gastadoEntre(h, '2026-12-01', '2026-12-31')).toBe(10000n);
  });

  it('a quien llena el formulario le cuenta que se puede dictar, cuando ya lleva varios', () => {
    const h = Array.from({ length: 5 }, () => g('2026-12-10', '100.00'));
    const ids = (x: Partial<DatosParaTi>) => hacerFichas(datos(x)).map((f) => f.id);
    expect(ids({ historia: h, sinDictar: true })).toContain('dictar');
    expect(ids({ historia: h.slice(1), sinDictar: true })).not.toContain('dictar');
    expect(ids({ historia: h })).not.toContain('dictar');
  });

  it('la tarjeta que vence sale con su pago listo; ya pagada, no sale', () => {
    const t = (pagar: string) => ({
      id: 't1',
      nombre: 'Visa',
      moneda: 'DOP',
      estado: {
        configurada: true,
        saldo: '0',
        deuda: '0',
        limite: null,
        fecha_limite: '2026-12-25',
        pago_sin_intereses: pagar,
      },
    });
    const [f] = hacerFichas(datos({ tarjetas: [t('5400.00')] }));
    expect(f).toMatchObject({
      titulo: 'Tu Visa vence mañana',
      accion: { ruta: '/registrar?tipo=pago_deuda&destino=t1&monto=5400.00' },
    });
    expect(hacerFichas(datos({ tarjetas: [t('0.00')] }))).toEqual([]);
  });

  it('el repaso de la semana sale solo al empezar la siguiente', () => {
    const h = [g('2026-12-16', '3000.00'), g('2026-12-09', '2000.00')];
    const f = hacerFichas(datos({ hoy: '2026-12-21', historia: h }));
    expect(f.map((x) => x.titulo)).toContain('Tu semana pasada');
    expect(f.find((x) => x.id.startsWith('semana'))?.texto).toBe(
      'Gastaste RD$ 3000.00: RD$ 1000.00 más que la anterior.',
    );
    expect(hacerFichas(datos({ hoy: '2026-12-24', historia: h }))).toEqual([]);
  });
});
