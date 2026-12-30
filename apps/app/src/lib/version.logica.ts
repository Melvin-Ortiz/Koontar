// Cuándo pasar sola a la versión nueva y cuándo preguntar. Recargar cierra lo que la persona
// tiene entre manos, así que solo pasa sola cuando acaba de abrir la app y no ha tocado nada.

/** Desde que abre, el tiempo en que una recarga todavía parece parte de abrir. */
export const ABRIENDO = 20_000;
/** Volver después de menos que esto no es abrirla: es ir a copiar un número y seguir. */
export const DORMIDA = 60_000;
/** Si acaba de recargar y sigue igual, otra recarga no lo arregla. */
export const OTRA_VEZ = 60_000;

export type Momento = {
  ahora: number;
  abierta: number;
  toco: boolean;
  /** Hay algo a medio escribir, una hoja abierta o algo guardándose. */
  ocupada: boolean;
  ultimaRecarga: number;
};

export const pasaSola = (m: Momento): boolean =>
  !m.toco && !m.ocupada && m.ahora - m.abierta < ABRIENDO && m.ahora - m.ultimaRecarga > OTRA_VEZ;

/** Pantallas donde se está haciendo algo que una recarga borra, aunque no haya texto escrito. */
export const esDeTrabajo = (ruta: string): boolean =>
  /^\/(anotar|registrar|importar|cierre)(\/|$)|\/(nueva|nuevo)$/.test(ruta);
