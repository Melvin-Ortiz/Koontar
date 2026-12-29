// Reglas del bloqueo de la app, sin pantalla ni almacenamiento.
//
// Qué protege: que quien tome tu teléfono o tu computadora con la sesión abierta vea tu dinero o
// lo cambie. Qué no: a alguien con el equipo desbloqueado y herramientas para leer su memoria.
// Para eso está cerrar sesión en todos los dispositivos.

export const LARGO_MINIMO = 6;
export const LARGO_MAXIMO = 8;
/** Con esta cantidad de fallos seguidos se cierra la sesión en este equipo. */
export const INTENTOS_MAXIMOS = 10;
/** En la web, con la app a la vista y sin usarla, se bloquea al menos tras esto. */
export const MINUTOS_QUIETA = 5;

export const TIEMPOS = [
  { valor: '0', etiqueta: 'Al salir' },
  { valor: '1', etiqueta: '1 min' },
  { valor: '5', etiqueta: '5 min' },
  { valor: '15', etiqueta: '15 min' },
] as const;

/** Por qué no sirve un PIN, o null si sirve. */
export function falloDePin(pin: string): string | null {
  if (!/^\d+$/.test(pin) || pin.length < LARGO_MINIMO || pin.length > LARGO_MAXIMO)
    return `Usa de ${LARGO_MINIMO} a ${LARGO_MAXIMO} números.`;
  const pasos = [...pin].slice(1).map((d, i) => Number(d) - Number(pin[i]));
  const seguido = pasos.every((p) => p === pasos[0] && Math.abs(p) <= 1);
  const mitad = pin.slice(0, pin.length / 2);
  const repetido = [1, 2, 3].some((n) => pin === pin.slice(0, n).repeat(pin.length / n || 0));
  if (seguido || repetido || pin === mitad + mitad) return 'Ese es muy fácil de adivinar.';
  return null;
}

/** Cuánto hay que esperar, en segundos, después de tantos fallos seguidos. */
export function esperaTras(fallos: number): number {
  if (fallos < 5) return 0;
  return [30, 60, 300, 900, 900][Math.min(fallos - 5, 4)] ?? 900;
}

/**
 * Si al volver toca pedir el PIN. `visto` es la última vez que la app estuvo a la vista.
 * Un reloj movido hacia atrás no sirve para saltárselo.
 */
export function tocaBloquear(visto: number | null, ahora: number, minutos: number): boolean {
  if (visto === null || visto > ahora) return true;
  return ahora - visto >= minutos * 60_000;
}
