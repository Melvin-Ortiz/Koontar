import { describe, expect, it } from 'vitest';

import { repartirAlto, repartirHasta, SEPARA } from './primeraVista';

const usado = (r: ReturnType<typeof repartirAlto>) =>
  r.tecla * 4 + SEPARA * 3 + (r.filas ? r.filas * r.ficha + SEPARA * (r.filas - 1) : 0);

describe('repartirAlto', () => {
  it('lo que se muestra cabe entero y con teclas cómodas, en cualquier alto', () => {
    for (const renglon of [20, 23, 26]) {
      for (let libre = 350; libre < 900; libre += 7) {
        const r = repartirAlto({ libre, enMedio: 45, fichas: 18, renglon });
        expect(usado(r)).toBeLessThanOrEqual(libre - 45);
        expect(r.tecla).toBeGreaterThanOrEqual(42);
        expect(r.filas).toBeGreaterThanOrEqual(1);
      }
    }
  });
  it('mientras más alto, más filas; nunca más de las que hay', () => {
    const filas = [330, 420, 520, 640].map(
      (libre) => repartirAlto({ libre, enMedio: 45, fichas: 18, renglon: 20 }).filas,
    );
    expect(filas).toEqual([...filas].sort());
    expect(repartirAlto({ libre: 900, enMedio: 45, fichas: 4, renglon: 20 }).filas).toBe(2);
  });
  it('si no cabe ni una fila, el teclado llena lo que se ve y pide juntar lo de arriba', () => {
    const r = repartirAlto({ libre: 230, enMedio: 45, fichas: 18, renglon: 20 });
    expect(r.corto).toBe(true);
    expect(r.tecla * 4 + SEPARA * 3).toBeLessThanOrEqual(230);
  });
  it('sin fichas, todo el alto es del teclado, con un tope', () => {
    expect(repartirAlto({ libre: 400, enMedio: 160, fichas: 0, renglon: 20 }).tecla).toBe(51);
    expect(repartirAlto({ libre: 900, enMedio: 160, fichas: 0, renglon: 20 }).tecla).toBe(62);
  });
  it('con sitio de sobra enseña también el bloque que sigue, entero', () => {
    const datos = { libre: 460, enMedio: 100, fichas: 0, renglon: 20 };
    const r = repartirHasta(datos, [90, 400]);
    expect(r.tecla * 4 + SEPARA * 3 + r.aire + 90).toBeLessThanOrEqual(360);
    expect(repartirHasta({ ...datos, libre: 330 }, [90])).toEqual(
      repartirAlto({ ...datos, libre: 330 }),
    );
  });
});
