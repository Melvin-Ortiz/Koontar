import { PREGUNTAS_KAKEIBO, type ClaveKakeibo } from "./kakeibo";

/**
 * El checklist Kakeibo del cierre mensual (§5.19, paso 2).
 *
 * Cuatro preguntas, cuatro respuestas de texto libre, todas opcionales: el
 * cierre es "sugerido, no forzoso" y el checklist también. Este módulo es lo
 * que decide qué se guarda de lo que el usuario escribió, y vive aparte de la
 * capa de queries porque es lo único de esta funcionalidad que Vitest puede
 * probar sin base de datos.
 *
 * La reflexión se guarda en `periodos_cierre.kakeibo_reflexion`, un `jsonb`
 * libre. "Libre" es la palabra que obliga a que esto exista: sin recorte, lo
 * que el navegador mande acaba en la fila.
 */

export type ReflexionKakeibo = Partial<Record<ClaveKakeibo, string>>;

/**
 * Tope por respuesta.
 *
 * No es una regla de negocio, es un límite de almacenamiento: `jsonb` no lo
 * impone y una respuesta de un megabyte entraría sin queja. 2000 caracteres son
 * de sobra para una reflexión mensual —unas 350 palabras— y el corte se hace
 * aquí y no en el `<textarea>`, porque un `maxLength` de HTML no sobrevive a
 * una llamada directa a la Server Action.
 */
export const MAX_CARACTERES_RESPUESTA = 2000;

const CLAVES = PREGUNTAS_KAKEIBO.map((p) => p.clave) as readonly ClaveKakeibo[];

/**
 * Recorta y limpia lo que llega del formulario.
 *
 * Devuelve `null` cuando no queda nada, y esa distinción importa: `null` es "no
 * se contestó" y `{}` sería "se contestó con cuatro respuestas vacías". La
 * primera es la verdad y la segunda ocuparía sitio afirmando algo falso — la
 * pantalla del histórico enseñaría una sección de reflexión sin reflexión.
 *
 * Tres garantías:
 *  1. Solo las cuatro claves del método. Cualquier otra se descarta.
 *  2. Espacios recortados; una respuesta que solo son espacios no es una
 *     respuesta.
 *  3. Truncado a `MAX_CARACTERES_RESPUESTA`, sin error: cortar es preferible a
 *     rechazar un cierre entero por un texto largo.
 */
export function normalizarReflexion(entrada: unknown): ReflexionKakeibo | null {
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) return null;

  const bruto = entrada as Record<string, unknown>;
  const salida: ReflexionKakeibo = {};

  for (const clave of CLAVES) {
    const valor = bruto[clave];
    if (typeof valor !== "string") continue;
    const texto = valor.trim().slice(0, MAX_CARACTERES_RESPUESTA);
    if (texto === "") continue;
    salida[clave] = texto;
  }

  return Object.keys(salida).length > 0 ? salida : null;
}

/** Lo que la pantalla necesita: las cuatro preguntas con lo ya contestado. */
export function reflexionParaFormulario(
  guardada: unknown,
): { clave: ClaveKakeibo; texto: string; respuesta: string }[] {
  const limpia = normalizarReflexion(guardada) ?? {};
  return PREGUNTAS_KAKEIBO.map((p) => ({
    clave: p.clave,
    texto: p.texto,
    respuesta: limpia[p.clave] ?? "",
  }));
}

/** ¿Contestó algo? Para no pintar una sección vacía en el histórico. */
export function tieneReflexion(guardada: unknown): boolean {
  return normalizarReflexion(guardada) !== null;
}
