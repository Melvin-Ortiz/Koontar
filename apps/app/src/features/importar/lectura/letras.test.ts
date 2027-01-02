import { describe, expect, it } from 'vitest';

import { blancoYNegro, type Grises } from './foto';
import {
  ABECEDARIO,
  cajasDe,
  encoger,
  leerLetras,
  letrasDe,
  palabrasDe,
  rectangulo,
  type Correr,
} from './letras';

/** La salida de la red para un texto: cada letra en dos pasos, con un vacío detrás. */
function salida(texto: string, seguro = 0.98) {
  const clases = ABECEDARIO.length;
  const pasos = [...texto].flatMap((l) => [
    ABECEDARIO.lastIndexOf(l),
    ABECEDARIO.lastIndexOf(l),
    0,
  ]);
  const datos = new Float32Array(pasos.length * clases);
  pasos.forEach((c, i) => (datos[i * clases + c] = seguro));
  return { datos, forma: [1, pasos.length, clases] };
}

describe('de la red a las palabras', () => {
  it('junta los pasos repetidos y quita los vacíos', () => {
    expect(
      letrasDe(salida('Total 1,100'))
        .map((x) => x.letra)
        .join(''),
    ).toBe('Total 1,100');
  });
  it('separa las palabras y las pone en su lugar del renglón', () => {
    const p = palabrasDe(letrasDe(salida('PAN 75')), 4);
    expect(p.map((x) => x.texto)).toEqual(['PAN', '75']);
    expect(p[0]!.desde).toBeLessThan(p[0]!.hasta);
    expect(p[0]!.hasta).toBeLessThanOrEqual(p[1]!.desde);
  });
});

describe('dónde hay renglones', () => {
  it('el rectángulo de unos puntos girados', () => {
    const g = Math.PI / 12;
    const puntos = [
      [-50, -10],
      [50, -10],
      [50, 10],
      [-50, 10],
    ].map(
      ([x, y]) =>
        [x! * Math.cos(g) - y! * Math.sin(g), x! * Math.sin(g) + y! * Math.cos(g)] as const,
    );
    const c = rectangulo([...puntos]);
    expect(c.largo).toBeCloseTo(100, 0);
    expect(c.alto).toBeCloseTo(20, 0);
    expect(c.giro).toBeCloseTo(g, 2);
  });
  it('una mancha suelta no es un renglón', () => {
    const mapa = new Float32Array(200 * 60);
    for (let y = 20; y < 30; y++) mapa.fill(0.9, y * 200 + 20, y * 200 + 150);
    mapa[50 * 200 + 190] = 0.9;
    const cajas = cajasDe(mapa, 200, 60);
    expect(cajas).toHaveLength(1);
    expect(cajas[0]!.cx).toBeCloseTo(85, -1);
  });
  it('encoger promedia', () => {
    const px = new Uint8ClampedArray([0, 200, 0, 200]);
    expect([...encoger({ px, ancho: 2, alto: 2 }, 1, 1)]).toEqual([100]);
  });
});

describe('una foto entera', () => {
  const foto: Grises = { px: new Uint8ClampedArray(640 * 320).fill(240), ancho: 640, alto: 320 };
  const correr =
    (derecho: string, alReves: string): Correr =>
    async (red, t) => {
      if (red === 'letras') {
        // La primera lectura es derecha; la segunda, dada la vuelta.
        vez++;
        return vez % 2 ? salida(derecho, 0.6) : salida(alReves, 0.97);
      }
      const [, , alto, ancho] = t.forma as [number, number, number, number];
      const datos = new Float32Array(ancho * alto);
      for (let y = 100; y < 116; y++) datos.fill(0.9, y * ancho + 100, y * ancho + 400);
      return { datos, forma: [1, 1, alto, ancho] };
    };
  let vez = 0;
  it('al revés, se queda con la lectura que tiene sentido', async () => {
    vez = 0;
    const r = await leerLetras(foto, correr('lEioL xx', 'Total 500'));
    expect(r.palabras.map((p) => p.texto)).toEqual(['Total', '500']);
    // Dada la vuelta, lo que estaba arriba queda abajo.
    expect(r.palabras[0]!.y0).toBeGreaterThan(160);
  });
  it('sin renglones no hay palabras', async () => {
    const r = await leerLetras(foto, async (_red, t) => ({
      datos: new Float32Array(t.forma[2]! * t.forma[3]!),
      forma: [1, 1, t.forma[2]!, t.forma[3]!],
    }));
    expect(r.palabras).toEqual([]);
  });
});

it('en blanco y negro, el borde de una sombra no se vuelve una mancha', () => {
  const ancho = 40;
  const px = new Uint8ClampedArray(ancho * ancho);
  for (let i = 0; i < px.length; i++) {
    const x = i % ancho;
    const luz = x < 20 ? 240 : 110;
    px[i] = x % 8 === 3 ? luz * 0.3 : luz;
  }
  const r = blancoYNegro({ px, ancho, alto: ancho }, 6);
  const fila = [...r.px.slice(20 * ancho, 21 * ancho)];
  expect([3, 11, 27, 35].map((x) => fila[x])).toEqual([0, 0, 0, 0]);
  expect([5, 13, 30, 38].map((x) => fila[x])).toEqual([255, 255, 255, 255]);
});
