import { describe, expect, it } from 'vitest';

import { cuadran, cuerpo, emparejar, estirar, MAXIMO, type BloqueMedido } from './parejas';

const c = (...altos: number[]): BloqueMedido[] => altos.map((alto) => ({ alto, estira: true }));
const fijo = (alto: number): BloqueMedido => ({ alto, estira: false });
const texto = (f: ReturnType<typeof emparejar>) =>
  f.map((x) => `${x.izquierda.join('-')}|${x.derecha.join('-')}`).join(' ');

describe('emparejar', () => {
  it('Inicio en escritorio: cada fila empieza y termina a la misma altura', () => {
    const izq = [...c(263, 158), fijo(123), ...c(80, 307, 235, 220)];
    const der = c(406, 255, 365, 221);
    // Puedes gastar y el viaje con Para ti; anotar con Avisos; primeros pasos con Cuentas;
    // Próximos con Metas; y Este mes a todo el ancho.
    expect(texto(emparejar(izq, der, 24))).toBe('0-2|0-1 2-4|1-2 4-5|2-3 5-6|3-4 6-7|4-4');
  });

  it('una lista larga acompaña a varios bloques', () => {
    expect(texto(emparejar(c(200, 60, 340), c(620), 24))).toBe('0-3|0-1');
  });

  it('dos parecidos y dos parecidos van en dos filas, no en una', () => {
    expect(texto(emparejar(c(200, 300), c(210, 280), 24))).toBe('0-1|0-1 1-2|1-2');
  });

  it('sin segunda columna, todo va a lo ancho', () => {
    expect(texto(emparejar(c(200, 300), [], 24))).toBe('0-1|0-0 1-2|0-0');
    expect(emparejar([], [], 24)).toEqual([]);
  });

  it('no pierde ni repite bloques, y respeta el orden', () => {
    let s = 7;
    const azar = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let v = 0; v < 200; v++) {
      const lado = () =>
        Array.from({ length: Math.floor(azar() * 7) }, () => ({
          alto: 40 + Math.floor(azar() * 500),
          estira: azar() > 0.25,
        }));
      const [a, b] = [lado(), lado()];
      let [i, j] = [0, 0];
      for (const f of emparejar(a, b, 24)) {
        expect([f.izquierda[0], f.derecha[0]]).toEqual([i, j]);
        [i, j] = [f.izquierda[1], f.derecha[1]];
      }
      expect([i, j]).toEqual([a.length, b.length]);
    }
  });
});

describe('cuadran', () => {
  it('avisa cuando el reparto de antes ya dejaría un hueco', () => {
    const filas = emparejar(c(300, 200), c(260, 210), 24);
    expect(cuadran(filas, c(300, 200), c(240, 210), 24)).toBe(true);
    expect(cuadran(filas, c(300, 200), c(120, 210), 24)).toBe(false);
  });
});

describe('estirar', () => {
  it('reparte lo que falta según el tamaño y deja fijo lo fijo', () => {
    const { altos, hueco } = estirar([...c(200, 100), fijo(50)], 428, 24);
    expect(hueco).toBe(0);
    expect(altos[2]).toBe(50);
    expect(altos.reduce((x, y) => x + y, 0) + 48).toBeCloseTo(428);
    expect(altos[0]! - 200).toBeCloseTo(2 * (altos[1]! - 100));
  });

  it('llega o se queda como es: nunca estira a medias', () => {
    expect(estirar(c(100), 100 * (1 + MAXIMO), 24)).toEqual({ altos: [180], hueco: 0 });
    expect(estirar(c(100), 300, 24)).toEqual({ altos: [100], hueco: 200 });
  });

  it('lo que se alinea es la caja: la nota de debajo no cuenta', () => {
    expect(cuerpo([...c(200), { alto: 130, estira: true, cola: 30 }], 24)).toBe(324);
  });

  it('con un tope propio respeta ese tope', () => {
    expect(estirar(c(100, 100), 400, 0, [10, 0])).toEqual({ altos: [110, 100], hueco: 190 });
  });
});
