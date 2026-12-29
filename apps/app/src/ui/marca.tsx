// La marca de Koontar. Sus piezas viven en Branding/ (una carpeta por versión) y las pone
// `npm run marca -- <version>`; aquí nunca se redibuja.
//   - logo-claro.webp y simbolo-claro.webp, para fondos claros.
//   - logo-oscuro.webp y simbolo-oscuro.webp, para fondos oscuros.
import { Image } from 'expo-image';

import { useTema } from './tema';

const LOGO_CLARO = require('../../assets/marca/logo-claro.webp');
const LOGO_OSCURO = require('../../assets/marca/logo-oscuro.webp');
const SIMBOLO_CLARO = require('../../assets/marca/simbolo-claro.webp');
const SIMBOLO_OSCURO = require('../../assets/marca/simbolo-oscuro.webp');

// Proporciones de las piezas recortadas (ancho / alto).
const PROPORCION_LOGO = 1440 / 367;
const PROPORCION_SIMBOLO = 352 / 384;

/** La K de Koontar. `tamano` es el alto en puntos. */
export function Simbolo({ tamano = 32 }: { tamano?: number }) {
  const t = useTema();
  return (
    <Image
      source={t.esquema === 'oscuro' ? SIMBOLO_OSCURO : SIMBOLO_CLARO}
      style={{ width: Math.round(tamano * PROPORCION_SIMBOLO), height: tamano }}
      contentFit="contain"
      accessibilityLabel="Koontar"
      accessibilityRole="image"
    />
  );
}

/**
 * El logo completo. `tamano` es el alto en puntos. Elige la versión según el fondo: por
 * defecto sigue al tema; `fondo="oscuro"` la fuerza para paneles oscuros (como el de tinta)
 * aunque la app esté en tema claro.
 */
export function Marca({ tamano = 36, fondo }: { tamano?: number; fondo?: 'claro' | 'oscuro' }) {
  const t = useTema();
  const oscuro = (fondo ?? (t.esquema === 'oscuro' ? 'oscuro' : 'claro')) === 'oscuro';
  return (
    <Image
      source={oscuro ? LOGO_OSCURO : LOGO_CLARO}
      style={{ width: Math.round(tamano * PROPORCION_LOGO), height: tamano }}
      contentFit="contain"
      accessibilityLabel="Koontar"
      accessibilityRole="header"
    />
  );
}
