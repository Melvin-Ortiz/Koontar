// Dos columnas de bloques, alineadas por filas: lo que va lado a lado empieza y termina igual.
// Aquí se decide qué bloques forman cada fila y cuánto se estira cada uno; medir y aplicar es de
// ui/Parejas.

export type BloqueMedido = {
  /** Lo que mide solo, sin estirar. */
  alto: number;
  /** Una tarjeta o una lista se estiran sin que se note; un botón o un campo, no. */
  estira: boolean;
  /** La nota debajo de su caja: lo que se alinea es la caja, no la nota. */
  cola?: number;
};

export type FilaPareja = {
  /** Desde qué bloque y hasta cuál (sin incluirlo), en cada columna. */
  izquierda: [number, number];
  derecha: [number, number];
};

/** Hasta aquí una tarjeta estirada se sigue viendo llena. */
export const ESTIRON = 0.4;
/** Y hasta aquí todavía vale la pena por terminar parejas; más allá se queda como es. */
export const MAXIMO = 0.8;

const suma = (xs: BloqueMedido[], hueco: number) =>
  xs.reduce((s, x) => s + x.alto, 0) + Math.max(0, xs.length - 1) * hueco;

const cede = (xs: BloqueMedido[]) => xs.reduce((s, x) => s + (x.estira ? x.alto : 0), 0);

/** Lo que mide la fila hasta el borde de su última caja. */
export const cuerpo = (xs: BloqueMedido[], hueco: number) =>
  suma(xs, hueco) - (xs.at(-1)?.cola ?? 0);

/** Si en todas las filas el lado corto llega al largo: un reparto de antes puede haber dejado de servir. */
export function cuadran(
  filas: FilaPareja[],
  izquierda: BloqueMedido[],
  derecha: BloqueMedido[],
  hueco: number,
): boolean {
  return filas.every((f) => {
    const [a, b] = [izquierda.slice(...f.izquierda), derecha.slice(...f.derecha)];
    if (a.length === 0 || b.length === 0) return true;
    const falta = cuerpo(a, hueco) - cuerpo(b, hueco);
    return Math.abs(falta) <= Math.max(8, cede(falta > 0 ? b : a) * MAXIMO);
  });
}

/** Qué tan mal se ve una fila: estirar poco casi no cuesta; dejar un hueco o un escalón, sí. */
function costo(a: BloqueMedido[], b: BloqueMedido[], hueco: number): number {
  const falta = cuerpo(a, hueco) - cuerpo(b, hueco);
  const puede = cede(falta > 0 ? b : a);
  const cuanto = puede > 0 ? Math.abs(falta) / puede : Infinity;
  const vacio = cuanto > MAXIMO ? Math.abs(falta) : 0;
  // Dos o más de cada lado en la misma fila: por dentro no empiezan a la misma altura.
  const escalones = Math.min(a.length, b.length) - 1;
  return (
    (cuanto <= MAXIMO ? (cuanto / ESTIRON) ** 2 * 0.5 : 0) +
    (vacio > 8 ? 2 + vacio / 120 : 0) +
    escalones * 0.9
  );
}

/** Lo que sobra de una columna va a todo el ancho, debajo de las parejas. */
const A_LO_ANCHO = 0.35;

/** Reparte los bloques en filas sin cambiarles el orden. */
export function emparejar(
  izquierda: BloqueMedido[],
  derecha: BloqueMedido[],
  hueco: number,
): FilaPareja[] {
  const [n, m] = [izquierda.length, derecha.length];
  const mejor: { costo: number; filas: FilaPareja[] }[][] = [];
  for (let i = n; i >= 0; i--) {
    mejor[i] = [];
    for (let j = m; j >= 0; j--) {
      if (i === n || j === m) {
        const filas: FilaPareja[] = [];
        for (let k = i; k < n; k++) filas.push({ izquierda: [k, k + 1], derecha: [m, m] });
        for (let k = j; k < m; k++) filas.push({ izquierda: [n, n], derecha: [k, k + 1] });
        mejor[i]![j] = { costo: filas.length * A_LO_ANCHO, filas };
        continue;
      }
      let opcion = { costo: Infinity, filas: [] as FilaPareja[] };
      for (let a = i + 1; a <= n; a++) {
        for (let b = j + 1; b <= m; b++) {
          const resto = mejor[a]![b]!;
          const total = costo(izquierda.slice(i, a), derecha.slice(j, b), hueco) + resto.costo;
          if (total < opcion.costo - 1e-9) {
            opcion = {
              costo: total,
              filas: [{ izquierda: [i, a], derecha: [j, b] }, ...resto.filas],
            };
          }
        }
      }
      mejor[i]![j] = opcion;
    }
  }
  return mejor[0]![0]!.filas;
}

/**
 * Cuánto mide cada bloque del lado corto para llegar al largo, y lo que quede de hueco abajo.
 * Si ni estirando llega, no estira nada: a medias se vería peor.
 */
export function estirar(
  bloques: BloqueMedido[],
  meta: number,
  hueco: number,
  /** Lo más que puede crecer cada uno; sin esto, lo que aguante una tarjeta. */
  tope?: number[],
): { altos: number[]; hueco: number } {
  const falta = Math.max(0, meta - suma(bloques, hueco));
  const puede = bloques.map((x, k) => (x.estira ? (tope?.[k] ?? x.alto * MAXIMO) : 0));
  const total = puede.reduce((s, x) => s + x, 0);
  if (!tope && falta > total + 0.5) return { altos: bloques.map((x) => x.alto), hueco: falta };
  const parte = total > 0 ? Math.min(1, falta / total) : 0;
  const altos = bloques.map((x, k) => x.alto + puede[k]! * parte);
  return { altos, hueco: Math.max(0, falta - total) };
}
