// Dónde se puede dictar y qué decir cuando no. Que el navegador tenga la función no basta: Brave
// la trae y falla siempre, y el iPhone no la deja usar a una app instalada desde la web.
import type { Equipo } from '@/lib/equipo';

/**
 * - `navegador`: el botón escucha.
 * - `teclado`: aquí no se puede escuchar, pero el teclado del teléfono sí dicta: el botón lleva a él.
 * - `null`: no hay ninguna forma, y el botón no sale.
 */
export type ModoDictado = 'navegador' | 'teclado' | null;

export type FalloVoz =
  'permiso' | 'dictado' | 'silencio' | 'red' | 'microfono' | 'teclado' | 'no_puede';

/** Tras dos fallos seguidos de red con conexión, es que este navegador no tiene el servicio. */
export const TOPE_RED = 2;

export const TOPE_MUDO = 2;

/**
 * Cómo se sigue oyendo cuando la persona hace una pausa para pensar:
 * - `corrido`: el navegador oye hasta que se le diga. En la computadora.
 * - `tandas`: se corta en cada pausa y se vuelve a empezar. En Android.
 * - `una`: una sola vez. El iPhone falla si se le pide otra sin tocar.
 */
export const comoOir = (sistema: Equipo['sistema'] | undefined): 'corrido' | 'tandas' | 'una' =>
  sistema === 'ios' ? 'una' : sistema === 'android' ? 'tandas' : 'corrido';

/** Lo que ya estaba escrito y lo que se acaba de decir: seguir dictando suma, no borra. */
export const sumarDicho = (antes: string, dicho: string): string =>
  [antes.trim(), dicho.trim()].filter(Boolean).join('\n');

export function modoDictado(p: {
  tieneReconocedor: boolean;
  equipo: Equipo | null;
  instalada: boolean;
  /** Ya se comprobó aquí que el navegador lo ofrece pero no funciona. */
  noPuede: boolean;
}): ModoDictado {
  if (!p.equipo) return null;
  const deTelefono = p.equipo.sistema === 'ios' || p.equipo.sistema === 'android';
  const sirve =
    p.tieneReconocedor &&
    !p.noPuede &&
    p.equipo.navegador !== 'dentro' &&
    !(p.equipo.sistema === 'ios' && p.instalada);
  if (sirve) return 'navegador';
  return deTelefono ? 'teclado' : null;
}

/** Qué pasó, según el error del navegador y lo que se sabe del equipo. */
export function falloDeVoz(
  error: string,
  p: {
    sistema: Equipo['sistema'];
    conRed: boolean;
    permiso: 'granted' | 'denied' | 'prompt' | null;
    /** Fallos seguidos de esa misma clase, contando este. */
    seguidos: number;
  },
): FalloVoz {
  const sinServicio: FalloVoz =
    p.sistema === 'ios' ? 'dictado' : p.sistema === 'android' ? 'teclado' : 'no_puede';
  if (error === 'not-allowed') return p.permiso === 'granted' ? sinServicio : 'permiso';
  if (error === 'service-not-allowed' || error === 'language-not-supported') return sinServicio;
  if (error === 'audio-capture') return 'microfono';
  // El iPhone a veces enciende el micrófono y no entrega nada, ni un error. La primera vez puede ser
  // que nadie habló; la segunda, mejor el micrófono del teclado, que sí funciona.
  if (error === 'mudo')
    return p.seguidos >= TOPE_MUDO && p.sistema === 'ios' ? 'teclado' : 'silencio';
  if (error === 'network') return p.conRed && p.seguidos >= TOPE_RED ? sinServicio : 'red';
  return 'silencio';
}

/** Dónde se devuelve el permiso del micrófono: la app ya no lo puede pedir. */
export function comoPermitir(e: Equipo | null, instalada: boolean): string {
  if (e?.sistema === 'ios') {
    return e.navegador === 'safari'
      ? 'En Safari, toca el botón junto a la dirección, Ajustes del sitio web, y permite el micrófono.'
      : 'En Ajustes de tu equipo, busca tu navegador y permite el micrófono.';
  }
  if (instalada) {
    return e?.sistema === 'android'
      ? 'Abre Koontar en tu navegador, toca el icono junto a la dirección y permite el micrófono.'
      : 'Toca los tres puntos de esta ventana y permite el micrófono en los permisos.';
  }
  return 'Toca el icono a la izquierda de la dirección y permite el micrófono.';
}

export const FALLO_VOZ: Record<Exclude<FalloVoz, 'permiso'>, [string, string]> = {
  dictado: ['El dictado está apagado', 'Enciéndelo en Ajustes, General, Teclado, Activar dictado.'],
  silencio: ['No te escuchamos', 'Toca Dictar otra vez y habla cerca del micrófono.'],
  microfono: ['No encontramos un micrófono', 'Conecta uno o escríbelo aquí arriba.'],
  teclado: ['Dicta con tu teclado', 'Toca el cuadro y luego el micrófono de tu teclado.'],
  red: ['No se pudo escuchar', 'Dictar necesita conexión. Escríbelo mientras tanto.'],
  no_puede: ['Este navegador no puede dictar', 'En Chrome, Edge o Safari sí. Aquí, escríbelo.'],
};
