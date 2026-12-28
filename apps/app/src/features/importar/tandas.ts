const MAX_POR_ENVIO = 1000;

/**
 * Parte los envíos grandes del más nuevo al más viejo y sin partir un día: así cada tanda
 * corre el saldo inicial hacia atrás sin contar dos veces la frontera.
 */
export function enTandas<T extends { fecha?: unknown }>(
  filas: readonly T[],
  maximo = MAX_POR_ENVIO,
) {
  if (filas.length <= maximo) return [filas.map((_, i) => i)];
  const orden = filas
    .map((f, i) => ({ i, fecha: String(f.fecha) }))
    .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : a.i - b.i));
  const tandas: number[][] = [];
  let actual: number[] = [];
  for (let k = 0; k < orden.length;) {
    let fin = k;
    while (fin < orden.length && orden[fin]!.fecha === orden[k]!.fecha) fin++;
    const dia = orden.slice(k, fin).map((x) => x.i);
    if (actual.length > 0 && actual.length + dia.length > maximo) {
      tandas.push(actual);
      actual = [];
    }
    actual.push(...dia);
    k = fin;
  }
  tandas.push(actual);
  return tandas;
}
