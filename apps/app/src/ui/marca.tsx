// La marca de Koontar: el logo real de Branding/, nunca redibujado.
// Las piezas salen de los originales con un recorte exacto (sin margen vacío) y fondo
// transparente, en assets/marca/:
//   - logo-claro.webp: texto oscuro, para fondos claros.
//   - logo-oscuro.webp: texto plateado, para fondos oscuros.
//   - simbolo.webp: solo la K con su flecha, para espacios pequeños.
import { Image } from 'expo-image';

import { useTema } from './tema';

const LOGO_CLARO = require('../../assets/marca/logo-claro.webp');
const LOGO_OSCURO = require('../../assets/marca/logo-oscuro.webp');
const SIMBOLO = require('../../assets/marca/simbolo.webp');

// Proporciones de las piezas recortadas (ancho / alto).
const PROPORCION_LOGO = 720 / 230;
const PROPORCION_SIMBOLO = 256 / 276;

/** La K de Koontar. `tamano` es el alto en puntos. */
export function Simbolo({ tamano = 32 }: { tamano?: number }) {
  return (
    <Image
      source={SIMBOLO}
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
