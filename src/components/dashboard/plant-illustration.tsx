/**
 * Ilustración propia de una planta en maceta (crecimiento / ahorro que
 * florece), en vez de depender de un ícono genérico de línea o un PNG
 * externo. Vectorial, con degradados — se ve nítida a cualquier tamaño.
 */
export function PlantIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} role="img" aria-label="Planta creciendo">
      <defs>
        <linearGradient id="plant-leaf-a" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="oklch(0.62 0.16 152)" />
          <stop offset="100%" stopColor="oklch(0.78 0.16 138)" />
        </linearGradient>
        <linearGradient id="plant-leaf-b" x1="1" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="oklch(0.56 0.15 158)" />
          <stop offset="100%" stopColor="oklch(0.72 0.16 145)" />
        </linearGradient>
        <linearGradient id="plant-pot" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="oklch(0.78 0.115 82)" />
          <stop offset="100%" stopColor="oklch(0.66 0.12 68)" />
        </linearGradient>
      </defs>

      {/* Maceta */}
      <path d="M14 33 L34 33 L31 45 Q24 47 17 45 Z" fill="url(#plant-pot)" />
      <rect x="12.5" y="29.5" width="23" height="5" rx="2.5" fill="oklch(0.84 0.1 84)" />

      {/* Tallo */}
      <path
        d="M24 30 C24 24 22 21 24 15"
        stroke="oklch(0.58 0.13 148)"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />

      {/* Hojas */}
      <path
        d="M24 21 C16 19 12 12 14 6 C22 8 26 14 24 21 Z"
        fill="url(#plant-leaf-a)"
      />
      <path
        d="M24 24 C32 22 36 15 34 9 C26 11 22 17 24 24 Z"
        fill="url(#plant-leaf-b)"
      />
      <path
        d="M24 17 C21 14 20 10 22 6 C26 9 27 13 24 17 Z"
        fill="oklch(0.83 0.17 132)"
      />

      {/* Brillo de crecimiento */}
      <circle cx="35" cy="8" r="2.4" fill="oklch(0.85 0.13 84)" opacity="0.9" />
      <circle cx="9" cy="14" r="1.5" fill="oklch(0.78 0.16 138)" opacity="0.7" />
    </svg>
  );
}
