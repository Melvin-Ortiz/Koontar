import { describe, expect, it } from 'vitest';

import type { Hecho } from '../historia/datos';
import { fraseDe, loQueMasAnotas, sumarFrase } from './frecuentes';

const h = (nombre: string, fecha: string, importe: string, mas: Partial<Hecho> = {}): Hecho => ({
  id: `${nombre}${fecha}`,
  tipo: 'gasto',
  fecha,
  nombre,
  importe,
  base: importe,
  cuentaId: 'c',
  otraCuentaId: null,
  categorias: [{ id: 'comida', base: importe }],
  recurrenteId: null,
  ...mas,
});

describe('loQueMasAnotas', () => {
  const hoy = '2026-12-31';
  it('cuenta lo repetido sin mirar mayúsculas y usa el último monto', () => {
    const r = loQueMasAnotas(
      [
        h('Colmado', '2026-12-01', '-300.00'),
        h('colmado', '2026-12-20', '-350.00'),
        h('Cine', '2026-12-21', '-900.00'),
      ],
      hoy,
    );
    expect(r).toEqual([{ nombre: 'Colmado', monto: '350.00', veces: 2, categoriaId: 'comida' }]);
  });
  it('deja fuera lo programado, los ingresos, lo viejo, lo del banco y lo que no tiene nombre', () => {
    const dos = (n: string, mas: Partial<Hecho>, f = ['2026-12-01', '2026-12-15']) =>
      f.map((x) => h(n, x, '-10.00', mas));
    expect(
      loQueMasAnotas(
        [
          ...dos('Luz', { recurrenteId: 'r' }),
          ...dos('Quincena', { tipo: 'ingreso' }),
          ...dos('Viejo', {}, ['2026-01-01', '2026-02-01']),
          ...dos(' ', {}),
          ...dos('Supermercado Nacional', { delBanco: true }),
          ...dos('Comisión por manejo de cuenta', {}),
          ...dos('Impuesto 0.15% transferencia', {}),
        ],
        hoy,
      ),
    ).toEqual([]);
  });
});

describe('las frases', () => {
  it('escribe el monto sin comas ni ceros de más', () => {
    expect(fraseDe({ nombre: 'Super', monto: '1250.00' })).toBe('1250 de Super');
    expect(fraseDe({ nombre: 'Super', monto: '1250.50' })).toBe('1250.50 de Super');
  });
  it('suma a lo escrito', () => {
    expect(sumarFrase('', '200 de pasaje')).toBe('200 de pasaje');
    expect(sumarFrase('500 de comida, ', '200 de pasaje')).toBe('500 de comida, 200 de pasaje');
  });
});
