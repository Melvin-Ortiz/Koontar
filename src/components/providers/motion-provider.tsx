"use client";

import { MotionConfig } from "framer-motion";
import type { ReactNode } from "react";

/**
 * Respeta la preferencia de movimiento reducido del sistema, en toda la app.
 *
 * ── Por qué existe ───────────────────────────────────────────────────────
 *
 * El rediseño del onboarding trajo un fondo con orbes de luz que laten sin
 * parar, una tarjeta 3D que se inclina siguiendo el cursor y una explosión de
 * confeti al terminar. Ninguna de las tres preguntaba por
 * `prefers-reduced-motion`.
 *
 * Esa preferencia no es una manía estética: quien la activa suele tener
 * trastornos vestibulares, y el movimiento continuo de fondo o una perspectiva
 * que se mueve bajo el cursor le producen mareo real. Es de las pocas
 * preferencias del sistema que existen por motivos médicos.
 *
 * ── Por qué aquí y no en cada componente ─────────────────────────────────
 *
 * `reducedMotion="user"` hace que Framer Motion desactive por sí solo las
 * animaciones de transformación cuando el sistema lo pide, en TODO lo que
 * cuelgue de este proveedor. Un `useReducedMotion()` por componente resuelve lo
 * mismo pero hay que acordarse en cada uno, y la próxima animación nacería otra
 * vez sin ella — que es exactamente lo que acaba de pasar.
 *
 * Va en el layout raíz y no en el del onboarding porque el resto de la app
 * también anima: los contadores del dashboard, las hojas modales, los gráficos.
 *
 * Lo que Framer no cubre —las animaciones puras de CSS— lo apaga el bloque
 * `@media (prefers-reduced-motion: reduce)` de `globals.css`.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
