// Lo que escribe la persona se adapta al espacio, nunca al revés. Aquí se acorta un nombre para
// los sitios estrechos; entero se ve siempre al abrirlo, y el lector de pantalla lo lee completo.

/** Lo que cabe en un nombre (cuenta, persona, meta, SAN, viaje, categoría). Igual en la base. */
export const LARGO_NOMBRE = 60;

/** "de", "los", "y": unen el nombre, pero no dicen de quién es. */
const ENLACES = new Set([
  'de',
  'del',
  'la',
  'las',
  'los',
  'el',
  'y',
  'e',
  'da',
  'di',
  'von',
  'van',
]);

/** Letras de verdad: un emoji o una tilde suelta cuentan como una y no se parten a la mitad. */
const letras = (x: string): string[] =>
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? [...new Intl.Segmenter('es', { granularity: 'grapheme' }).segment(x)].map((s) => s.segment)
    : Array.from(x);

/**
 * Corta para usarlo dentro de una frase o un botón: "Ahorro para la casa de la…". Termina en
 * palabra entera si no se pierde mucho, y nunca deja un "de" colgando antes de los puntos.
 */
export function corto(texto: string, maximo = 24): string {
  const limpio = texto.trim().replace(/\s+/g, ' ');
  const todas = letras(limpio);
  if (todas.length <= maximo) return limpio;
  let queda = todas.slice(0, maximo - 1).join('');
  const espacio = queda.lastIndexOf(' ');
  const sigue = todas[maximo - 1] !== ' ';
  if (sigue && espacio >= maximo * 0.5) queda = queda.slice(0, espacio);
  const palabras = queda.trim().split(' ');
  while (palabras.length > 1 && ENLACES.has(palabras.at(-1)!.toLowerCase())) palabras.pop();
  return `${palabras.join(' ').replace(/[\s,.;:(·-]+$/, '')}…`;
}

/**
 * Nombres de personas para debajo de una cara. Si no cabe, va como en la agenda del teléfono:
 * nombre e inicial ("María A."). Si dos personas quedan iguales, cada una suma otra inicial.
 */
export function nombresCortos(nombres: readonly string[], maximo = 12): string[] {
  const partes = nombres.map((n) => {
    const p = n.trim().split(/\s+/).filter(Boolean);
    return {
      entero: p.join(' '),
      primero: p[0] ?? '',
      resto: p.slice(1).filter((x) => !ENLACES.has(x.toLowerCase())),
    };
  });
  const con = (i: number, iniciales: number) => {
    const { entero, primero, resto } = partes[i]!;
    if (letras(entero).length <= maximo) return entero;
    const cola = resto.slice(0, iniciales).map((x) => `${letras(x)[0]!.toUpperCase()}.`);
    const espacio = maximo - cola.join(' ').length - (cola.length ? 1 : 0);
    return [corto(primero, Math.max(4, espacio)), ...cola].join(' ');
  };
  const cuantas = nombres.map(() => 1);
  for (let vuelta = 2; vuelta <= 3; vuelta++) {
    const vistos = nombres.map((_, i) => con(i, cuantas[i]!));
    vistos.forEach((v, i) => {
      if (vistos.some((o, j) => j !== i && o === v)) cuantas[i] = vuelta;
    });
  }
  return nombres.map((_, i) => con(i, cuantas[i]!));
}

/** Las iniciales de una cara: las de sus dos primeras palabras que nombran ("MA", no "Md"). */
export function iniciales(nombre: string): string {
  const palabras = nombre
    .split(/[^\p{L}\p{N}\p{Extended_Pictographic}\u200D\uFE0F]+/u)
    .filter(Boolean);
  const buenas = palabras.filter((x, i) => i === 0 || !ENLACES.has(x.toLowerCase()));
  return (
    buenas
      .slice(0, 2)
      .map((x) => letras(x)[0])
      .join('')
      .toUpperCase() || 'K'
  );
}

/** Un número y su "%" (o su "RD$") no se separan al pasar de línea. */
export const juntos = (x: string): string =>
  x.replace(/(\d) %/g, '$1\u00A0%').replace(/(\$|€) (?=\d)/g, '$1\u00A0');

/** Una palabra tan larga que no cabe en un teléfono: se parte con guion donde toca. */
export const palabraLarga = (x: string): boolean => x.length >= 18 && /\S{18}/.test(x);

/** Para buscar: «Peña» y «pena» son lo mismo. */
export const sinTildes = (x: string): string =>
  x
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
