import { describe, expect, it } from 'vitest';

import { emparejarLuz, grisesDe, inclinacion, type Grises } from './foto';

/** Un papel con renglones de "letras" (rayitas), girado, con la luz que se le diga. */
function papel(grados: number, luz: (x: number, y: number) => number = () => 1): Grises {
  const ancho = 900;
  const alto = 1200;
  const px = new Uint8ClampedArray(ancho * alto);
  const a = (grados * Math.PI) / 180;
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++) {
      const dx = x - ancho / 2;
      const dy = y - alto / 2;
      const u = dx * Math.cos(a) + dy * Math.sin(a) + 320;
      const v = -dx * Math.sin(a) + dy * Math.cos(a) + 480;
      const enPapel = u >= 0 && u < 640 && v >= 0 && v < 960;
      const letra =
        enPapel && u > 40 && u < 600 && v % 40 < 16 && (u + Math.floor(v / 40) * 37) % 23 < 15;
      px[y * ancho + x] = (enPapel ? (letra ? 40 : 240) : 70) * luz(x, y);
    }
  return { px, ancho, alto };
}

describe('preparar la foto de un papel', () => {
  it.each([0, 4, -9, 17])('encuentra el giro: %s grados', (grados) => {
    const r = inclinacion(emparejarLuz(papel(grados)));
    expect(r.acostada).toBe(false);
    expect(Math.abs(r.grados - grados)).toBeLessThanOrEqual(0.5);
  });

  it('sabe cuándo está acostada', () => {
    expect(inclinacion(emparejarLuz(papel(90))).acostada).toBe(true);
  });

  it('recorta el papel y deja fuera la mesa', () => {
    const r = emparejarLuz(papel(0));
    expect(r.ancho).toBeLessThan(720);
    expect(r.alto).toBeLessThan(1040);
  });

  it('una sombra no se lleva las letras de ese lado', () => {
    const r = emparejarLuz(papel(0, (x) => (x > 450 ? 0.4 : 1)));
    // Papel blanco y letra negra a los dos lados, en el segundo renglón.
    const en = (desde: number, hasta: number) => {
      const fila = r.px.subarray(
        Math.round(r.alto / 2) * r.ancho,
        (Math.round(r.alto / 2) + 1) * r.ancho,
      );
      return fila.subarray(Math.round(r.ancho * desde), Math.round(r.ancho * hasta));
    };
    for (const lado of [en(0.25, 0.4), en(0.6, 0.75)])
      expect(Math.max(...lado)).toBeGreaterThan(220);
  });

  it('una captura en modo oscuro queda en negro sobre blanco', () => {
    const g: Grises = { px: new Uint8ClampedArray(400 * 400).fill(20), ancho: 400, alto: 400 };
    for (let y = 40; y < 360; y++) if (y % 40 < 10) g.px.fill(230, y * 400 + 50, y * 400 + 150);
    const r = emparejarLuz(g);
    expect(r.px[125 * r.ancho + 100]!).toBeLessThan(80);
    expect(r.px[300 * r.ancho + 300]!).toBeGreaterThan(220);
  });

  it('los grises salen de los tres colores', () => {
    const g = grisesDe(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]), 2, 1);
    expect([...g.px]).toEqual([255, 0]);
  });
});
