// Qué se puede escribir en cada campo. Lo que no toca no entra, y el campo dice por qué: borrar
// en silencio deja a la gente pensando que el teclado falla. Lo pegado con formato sí se entiende
// ("RD$ 1,250.50", "1.250,50").

export type TipoEntrada =
  /** Un monto: cifras y dos decimales. Las comas las pone la app. */
  | 'dinero'
  /** Cuánto vale una moneda: como el dinero, con cuatro decimales. */
  | 'tasa'
  /** Un porcentaje: hasta 999.99. */
  | 'porcentaje'
  /** Solo cifras: un día, unos meses, un turno. */
  | 'entero'
  /** El código que llega por correo. */
  | 'codigo'
  /** El nombre de alguien: letras, espacios, punto, guion y apóstrofo. */
  | 'persona'
  /** Cómo se llama algo: letras, cifras y la puntuación de siempre. */
  | 'titulo'
  /** Un correo: sin espacios ni signos que un correo no lleva. */
  | 'correo';

const NUMEROS: Partial<Record<TipoEntrada, { enteros: number; decimales: number }>> = {
  dinero: { enteros: 12, decimales: 2 },
  tasa: { enteros: 7, decimales: 4 },
  porcentaje: { enteros: 3, decimales: 2 },
  entero: { enteros: 6, decimales: 0 },
};

export const esNumero = (tipo: TipoEntrada) => tipo in NUMEROS;
/** Los que se ven con comas de miles. */
export const llevaMiles = (tipo: TipoEntrada) => tipo === 'dinero' || tipo === 'tasa';

/** Lo que se le dice a quien escribe algo que no va. */
export const AVISO_ENTRADA: Record<TipoEntrada, string> = {
  dinero: 'Aquí van solo números. Las comas se ponen solas.',
  tasa: 'Aquí van solo números. Las comas se ponen solas.',
  porcentaje: 'Aquí van solo números, sin el signo %.',
  entero: 'Aquí van solo números.',
  codigo: 'El código son 6 números.',
  persona: 'Aquí van solo letras.',
  titulo: 'Ese signo no va aquí.',
  correo: 'Un correo no lleva espacios ni ese signo.',
};

const LETRAS = /[^\p{L}\p{M} .'’-]/gu;
const TITULO = /[^\p{L}\p{M}\p{N} .,:;'’"“”«»¿?¡!()/&+%#°º–-]/gu;
const CORREO = /[\s<>()[\]\\,;:"]/g;

/** De lo escrito o pegado a una cifra con punto decimal y sin comas: "1250.5". */
function cifra(texto: string, enteros: number, decimales: number, signo: boolean): string {
  let s = texto.replace(/[^\d.,-]/g, '');
  const menos = signo && s.startsWith('-') ? '-' : '';
  s = s.replace(/-/g, '');
  const coma = s.lastIndexOf(',');
  const punto = s.lastIndexOf('.');
  // "1.250,50": pegado de donde la coma es el decimal. "1,250.50" es como se escribe aquí.
  if (punto >= 0 && coma > punto) s = s.replace(/\./g, '').replace(',', '.');
  // Una coma recién puesta al final es el punto del teclado.
  else if (punto < 0 && coma >= 0 && coma === s.length - 1) s = `${s.slice(0, -1)}.`;
  // "1.250.000": los puntos separan miles.
  if (/^\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, '');
  s = s.replace(/,/g, '');
  const p = s.indexOf('.');
  const ent = (p < 0 ? s : s.slice(0, p)).replace(/^0+(?=\d)/, '').slice(0, enteros);
  if (p < 0 || decimales === 0) return menos + ent;
  return `${menos}${ent || '0'}.${s
    .slice(p + 1)
    .replace(/\./g, '')
    .slice(0, decimales)}`;
}

export type Reglas = {
  /** Lo más grande que tiene sentido: un día no pasa de 31. */
  maximo?: number;
  /** Puede ser negativo: el saldo de una cuenta en rojo. */
  conSigno?: boolean;
};

/**
 * Lo escrito, sin lo que no va. `antes` es lo que ya había: un signo raro que vino del banco no
 * se pierde por corregir otra letra.
 */
export function limpiar(
  tipo: TipoEntrada,
  texto: string,
  { maximo, conSigno = false }: Reglas = {},
  antes = '',
): { valor: string; quitado: boolean } {
  const n = NUMEROS[tipo];
  if (n) {
    const valor = cifra(texto, n.enteros, n.decimales, conSigno);
    if (maximo !== undefined && Number(valor) > maximo) return { valor: antes, quitado: true };
    const conPunto = n.decimales > 0;
    // Un símbolo de moneda, un % o un espacio vienen con lo pegado: no son un error.
    const raro = texto
      .replace(conPunto ? /[\d.,\s]/g : /[\d\s]/g, '')
      .replace(/RD\$|US\$|[$€%]/g, '');
    return { valor, quitado: conSigno ? raro.replace(/^-/, '') !== '' : raro !== '' };
  }
  if (tipo === 'codigo') {
    const valor = texto.replace(/\D/g, '').slice(0, 6);
    return { valor, quitado: /[^\d\s-]/.test(texto) };
  }
  const fuera = tipo === 'persona' ? LETRAS : tipo === 'correo' ? CORREO : TITULO;
  const valor = texto.replace(fuera, (x) => (tipo !== 'correo' && antes.includes(x) ? x : ''));
  return { valor, quitado: valor !== texto };
}

/** El teclado que le toca a cada tipo en el teléfono. */
export const TECLADO: Record<
  TipoEntrada,
  { keyboardType: 'decimal-pad' | 'number-pad' | 'email-address' | 'default' }
> = {
  dinero: { keyboardType: 'decimal-pad' },
  tasa: { keyboardType: 'decimal-pad' },
  porcentaje: { keyboardType: 'decimal-pad' },
  entero: { keyboardType: 'number-pad' },
  codigo: { keyboardType: 'number-pad' },
  persona: { keyboardType: 'default' },
  titulo: { keyboardType: 'default' },
  correo: { keyboardType: 'email-address' },
};

type ConCursor = Pick<HTMLInputElement, 'selectionStart' | 'setSelectionRange'> | null;

/** Cuántos caracteres quedan después del cursor. Un campo de correo no lo dice: no se toca. */
export const trasCursor = (campo: ConCursor, texto: string): number | null =>
  campo?.selectionStart == null ? null : texto.length - campo.selectionStart;

/** Mueve el cursor, salvo en los campos (correo) donde el navegador lo prohíbe con un error. */
export function ponerCursor(campo: ConCursor, sitio: number) {
  if (campo?.selectionStart == null) return;
  const p = Math.max(0, sitio);
  campo.setSelectionRange(p, p);
}
