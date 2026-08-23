"use client";

import { useSyncExternalStore } from "react";

/**
 * Devuelve `false` durante el render del servidor y el primer render del
 * cliente, y `true` una vez hidratado.
 *
 * Sirve para lo que solo se conoce en el navegador —el tema resuelto, el ancho
 * de pantalla, una preferencia guardada— y que por tanto no se puede pintar en
 * el servidor sin provocar un desajuste de hidratación.
 *
 * Se implementa con `useSyncExternalStore` y no con el clásico
 * `useEffect(() => setMontado(true), [])` porque ese patrón llama a `setState`
 * en el cuerpo de un efecto: fuerza un segundo render en CADA montaje y React
 * lo desaconseja explícitamente. Aquí el valor sale directamente del snapshot
 * correcto según el entorno, sin render extra.
 *
 * La suscripción es vacía a propósito: pasar de no hidratado a hidratado ocurre
 * una sola vez y nunca vuelve atrás, así que no hay nada a lo que suscribirse.
 */
const sinSuscripcion = () => () => {};
const enCliente = () => true;
const enServidor = () => false;

export function useHidratado(): boolean {
  return useSyncExternalStore(sinSuscripcion, enCliente, enServidor);
}
