// Los bancos escriben "NETFLIX.COM 8845" o "CARGO MANEJO DE CUENTA". Aquí se deja como lo
// escribiría una persona. Lo que ya viene con minúsculas no se toca. Lógica pura.
const SIGLAS = new Set(
  'ACH AFP ARS ATH ATM BHD CEPM CAASD DGII GBC HBO ITBIS INAPA INTEC KFC LBTR NCF POS SFS TSS UNIBE US UTESA'.split(
    ' ',
  ),
);
const MENORES = new Set('de del la las el los y e en por para con a al'.split(' '));

const palabra = (p: string) => {
  const letras = p.replace(/[^\p{L}]/gu, '');
  // Sin vocales y corta es una sigla ("JMMB"); con números, un código.
  if (
    SIGLAS.has(letras) ||
    (letras.length > 1 && letras.length <= 4 && !/[AEIOUÁÉÍÓÚY]/.test(letras))
  )
    return p;
  return p.toLowerCase();
};
const mayuscula = (p: string) => p.replace(/\p{L}/u, (c) => c.toUpperCase());

function limpiar(nombre: string): string {
  const s = nombre.replace(/\s+/g, ' ').trim();
  const corto = s
    .replace(/\.COM(?:\/\S*)?(?=\s|$)/i, '')
    .replace(/\s*[*#]\S*.*$/, '')
    .replace(/[,\s]+(?:S\.?\s?R\.?\s?L|S\.?\s?A\.?\s?S|S\.?\s?A|E\.?\s?I\.?\s?R\.?\s?L)\.?$/i, '')
    .replace(/(?:\s+(?:\d{3,}|[A-Z]*\d{4,}\S*))+$/, '')
    .trim();
  return corto.length >= 3 ? corto : s;
}

/** Un comercio: "EDESUR DOMINICANA" → "Edesur Dominicana". */
export function nombreComercio(nombre: string): string {
  if (/\p{Ll}/u.test(nombre)) return nombre.trim();
  return limpiar(nombre)
    .split(' ')
    .map((p, i) => {
      const x = palabra(p);
      return i > 0 && MENORES.has(x) ? x : mayuscula(x);
    })
    .join(' ');
}

/** Un concepto: "CARGO MANEJO DE CUENTA" → "Cargo manejo de cuenta". */
export function nombreConcepto(nombre: string): string {
  if (/\p{Ll}/u.test(nombre)) return nombre.trim();
  return mayuscula(nombre.replace(/\s+/g, ' ').trim().split(' ').map(palabra).join(' '));
}
