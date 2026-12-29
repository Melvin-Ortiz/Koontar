import { describe, expect, it } from 'vitest';

import { nombreComercio, nombreConcepto } from './nombre';

describe('nombres del banco', () => {
  it.each([
    ['NETFLIX.COM 8845', 'Netflix'],
    ['EDESUR DOMINICANA', 'Edesur Dominicana'],
    ['HBO MAX', 'HBO Max'],
    ['APPLE.COM/BILL', 'Apple'],
    ['COLMADO LA ESQUINA', 'Colmado la Esquina'],
    ['SPOTIFY *P1A2B3', 'Spotify'],
    ['Colmado Don Pedro 12', 'Colmado Don Pedro 12'],
    ['SUPERMERCADO DEMO, S.R.L.', 'Supermercado Demo'],
    ['EL DEMO SA', 'El Demo'],
    ['7 ELEVEN', '7 Eleven'],
  ])('%s → %s', (a, b) => expect(nombreComercio(a)).toBe(b));
  it.each([
    ['CARGO MANEJO DE CUENTA', 'Cargo manejo de cuenta'],
    ['COMISION RETIRO ATH OTRO BANCO', 'Comision retiro ATH otro banco'],
    ['IMPUESTO 0.15% DGII', 'Impuesto 0.15% DGII'],
  ])('%s → %s', (a, b) => expect(nombreConcepto(a)).toBe(b));
});
