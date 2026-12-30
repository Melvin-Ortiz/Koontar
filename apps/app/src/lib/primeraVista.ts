/**
 * Cuánto mide cada tecla y cada ficha para que, al entrar, lo último que se ve quede entero justo
 * encima del botón de abajo. Las medidas son en px de pantalla.
 */
export interface Reparto {
  /** Alto de cada tecla de número. */
  tecla: number;
  /** Alto de cada ficha y cuántas filas de fichas se muestran. */
  ficha: number;
  filas: number;
  /** Con menos de dos filas a la vista conviene juntar lo de arriba. */
  corto: boolean;
  /** Lo que sobra con las teclas en su máximo: va alrededor del monto. */
  aire: number;
}

export const SEPARA = 8;
/** Lo mínimo que se toca con comodidad y lo máximo antes de verse desproporcionado. */
const TECLA = { min: 42, max: 62 };
/** Lo que queda entre lo último que se ve y el botón: menos que el espacio entre bloques. */
const AIRE = 9;
/** Lo más que se separa el monto cuando sobra sitio. */
const SUELTO = 56;
const COLUMNAS = 3;

const cota = (x: number, a: number, b: number) => Math.min(Math.max(Math.floor(x), a), b);
const teclas = (alto: number) => alto * 4 + SEPARA * 3;
/** El alto de tecla con el que las cuatro filas llenan ese sitio. */
const teclaPara = (sitio: number) => cota((sitio - SEPARA * 3) / 4, TECLA.min, TECLA.max);

export function repartirAlto({
  libre,
  enMedio,
  fichas,
  renglon,
}: {
  /** Alto entre lo de arriba y el botón. */
  libre: number;
  /** Lo que hay entre el teclado y las fichas, o entre el teclado y lo último que se ve. */
  enMedio: number;
  fichas: number;
  /** Alto de una línea del nombre, que crece con la letra elegida. */
  renglon: number;
}): Reparto {
  const sitio = Math.floor(libre - enMedio - AIRE);
  // El icono, dos líneas de nombre y el borde.
  const fichaMin = 38 + renglon * 2;
  const fichaMax = fichaMin + 26;
  const todas = Math.ceil(fichas / COLUMNAS);
  const suelto = (usado: number) => cota(sitio - usado, 0, SUELTO);
  if (todas === 0) {
    const tecla = teclaPara(sitio);
    const aire = suelto(teclas(tecla));
    return { tecla, ficha: fichaMin, filas: 0, corto: tecla === TECLA.min, aire };
  }
  const filasMax = Math.floor((sitio - teclas(TECLA.min) + SEPARA) / (fichaMin + SEPARA));
  if (filasMax < 1) {
    // Ni una fila cabe entera: el teclado llena lo que se ve y las fichas quedan todas debajo.
    const tecla = teclaPara(sitio + enMedio);
    return { tecla, ficha: fichaMin, filas: Math.min(todas, 2), corto: true, aire: 0 };
  }
  const filas = cota(filasMax, 1, Math.min(todas, 4));
  const entre = SEPARA * (filas - 1);
  // Lo que sobra va primero a las fichas, que se tocan con prisa; luego, a las teclas.
  const comoda = cota((sitio - teclas(TECLA.min) - entre) / filas, fichaMin, fichaMin + 12);
  const tecla = teclaPara(sitio - comoda * filas - entre);
  const ficha = cota((sitio - teclas(tecla) - entre) / filas, fichaMin, fichaMax);
  const aire = suelto(teclas(tecla) + ficha * filas + entre);
  return { tecla, ficha, filas, corto: filas < Math.min(todas, 2), aire };
}

/**
 * Si después de las fichas todavía hay sitio para otro bloque entero, también se ve: `finales`
 * dice cuánto más abajo termina cada uno. Se toma el más lejano que quepa con teclas cómodas.
 */
export function repartirHasta(
  datos: Parameters<typeof repartirAlto>[0],
  finales: readonly number[],
): Reparto {
  for (const mas of [...finales].sort((a, b) => b - a)) {
    if (mas <= 0) continue;
    const r = repartirAlto({ ...datos, libre: datos.libre - mas });
    if (r.tecla >= 46 && !r.corto && r.filas >= Math.ceil(datos.fichas / COLUMNAS)) return r;
  }
  return repartirAlto(datos);
}
