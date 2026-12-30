/**
 * El espacio entre bloques con el que, al entrar en una pantalla, el borde de abajo no parte por
 * la mitad ningún texto, botón ni fila. Se mueve pocos píxeles: no se nota, y nada sale cortado.
 */
export interface Pieza {
  /** Dónde empieza y dónde termina, en px desde arriba de lo que se ve, con el espacio actual. */
  arriba: number;
  abajo: number;
  /** Cuántos espacios entre bloques tiene encima: eso se corre por cada px de más. */
  antes: number;
  /** Cuánto molesta verla partida. */
  peso: number;
}

/** Cuánto se puede juntar o separar cada espacio. */
export const RESPIRO = { min: -8, max: 14 };
/** Lo que asoma o falta por menos de esto no se nota. */
const HOLGURA = 2;

/** Cuántos px más (o menos) lleva cada espacio entre bloques. */
export function elegirRespiro({
  piezas,
  borde,
  actual,
}: {
  piezas: readonly Pieza[];
  borde: number;
  actual: number;
}): number {
  let mejor = 0;
  let menor = Infinity;
  for (let g = RESPIRO.min; g <= RESPIRO.max; g += 1) {
    let costo = Math.abs(g) / 100;
    let fin = 0;
    for (const p of piezas) {
      const corre = p.antes * (g - actual);
      fin = Math.max(fin, p.abajo + corre);
      if (p.arriba + corre < borde - HOLGURA && p.abajo + corre > borde + HOLGURA) costo += p.peso;
    }
    // Si juntando un poco cabe todo, mejor: no hay que bajar.
    if (fin <= borde && g <= 0) costo -= 1;
    if (costo < menor) {
      menor = costo;
      mejor = g;
    }
  }
  return mejor;
}
