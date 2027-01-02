// Listas que se leen por partes sin que la pantalla crezca.

/** Una lista partida en grupos de `n`. */
export function enPartes<T>(lista: readonly T[], n: number): T[][] {
  const partes: T[][] = [];
  for (let i = 0; i < lista.length; i += Math.max(1, n))
    partes.push(lista.slice(i, i + Math.max(1, n)));
  return partes;
}

/**
 * De dónde a dónde va cada página, todas llenas: la primera y la última se corren para no dejar un
 * hueco con un solo renglón. `ancla` empieza siempre una página si caben las que le siguen: la cuota
 * que viene queda de primera, y lo que ya pasó, en las de antes. Con `abierta` faltan por llegar, y
 * la última se queda como esté.
 */
export function cortes(
  total: number,
  porPagina: number,
  ancla = 0,
  abierta = false,
): [number, number][] {
  const n = Math.max(1, porPagina);
  if (total <= 0) return [];
  if (total <= n) return [[0, total]];
  const primera = Math.min(ancla, total - 1) % n;
  const inicios = primera > 0 ? [0] : [];
  for (let i = primera; i < total; i += n) inicios.push(abierta ? i : Math.min(i, total - n));
  return [...new Set(inicios)].map((i) => [i, Math.min(total, i + n)]);
}

/** Cuántos renglones por página: uno o dos de más se quedan a la vista antes que abrir otra. */
export const porPaginaDe = (total: number, tope = 8): number =>
  total <= tope + 2 ? Math.max(1, total) : tope;

/** En qué página se abre: la que empieza en él, o la primera donde sale. */
export function paginaDe(paginas: readonly [number, number][], i: number): number {
  const suya = paginas.findIndex(([a]) => a === i);
  return Math.max(0, suya >= 0 ? suya : paginas.findIndex(([a, b]) => i >= a && i < b));
}
