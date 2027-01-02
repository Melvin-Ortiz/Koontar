import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { SafeAreaProvider, type Metrics } from 'react-native-safe-area-context';

/** Los bordes que tapa el equipo, medidos antes de pintar para que nada salte. */
function medir(): Metrics | null {
  if (typeof document === 'undefined') return null;
  const e = document.createElement('div');
  e.style.cssText =
    'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)';
  document.body.append(e);
  const c = getComputedStyle(e);
  const top = parseFloat(c.paddingTop) || 0;
  const bottom = parseFloat(c.paddingBottom) || 0;
  e.remove();
  return {
    insets: { top, bottom, left: 0, right: 0 },
    frame: { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight },
  };
}
const MEDIDAS = medir();

/**
 * En la web no lleva la biblioteca de gestos, que pesaba un tercio de la primera descarga. Sí mide
 * los bordes: Expo Router los da siempre en cero en la web, y en un iPhone con la app instalada los
 * botones de abajo quedaban debajo de la raya de inicio.
 */
export function Base({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <SafeAreaProvider initialMetrics={MEDIDAS} style={style}>
      {children}
    </SafeAreaProvider>
  );
}
