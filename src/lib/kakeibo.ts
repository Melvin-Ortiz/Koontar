/**
 * Catálogo de presentación de la vista Kakeibo (§5.2).
 *
 * Vive aparte de `queries/kakeibo.ts` porque aquel es un archivo `"use server"`
 * y ahí solo se pueden exportar funciones asíncronas: cada export se publica
 * como Server Action con su propio endpoint, y una constante no puede serlo.
 *
 * Es el mismo criterio que separa `metas-catalogo.ts` de sus queries: los
 * catálogos estáticos de presentación son datos del cliente, no del servidor.
 */

export type GrupoKakeibo = "supervivencia" | "opcional" | "cultura" | "extra";

export const GRUPOS_KAKEIBO: GrupoKakeibo[] = [
  "supervivencia",
  "opcional",
  "cultura",
  "extra",
];

/**
 * Las cuatro preguntas del método, en el orden en que se responden.
 *
 * No es decoración: Kakeibo ES este formulario. El método japonés consiste en
 * pararse a contestarlas antes de gastar, y la vista existe para ponerlas
 * delante con los números al lado.
 */
export const PREGUNTAS_KAKEIBO = [
  "¿Cuánto dinero tengo?",
  "¿Cuánto me gustaría ahorrar?",
  "¿Cuánto estoy gastando?",
  "¿Cómo puedo mejorar?",
] as const;

export const ETIQUETAS_GRUPO: Record<GrupoKakeibo, { nombre: string; explicacion: string }> = {
  supervivencia: {
    nombre: "Supervivencia",
    explicacion: "Lo que no puedes dejar de pagar: techo, comida, transporte, salud.",
  },
  opcional: {
    nombre: "Opcional",
    explicacion: "Lo que disfrutas y podrías recortar: restaurantes, ropa, caprichos.",
  },
  cultura: {
    nombre: "Cultura",
    explicacion: "Lo que te forma: libros, cursos, museos, música.",
  },
  extra: {
    nombre: "Extra",
    explicacion: "Lo inesperado y lo que no se repite: reparaciones, regalos, imprevistos.",
  },
};
