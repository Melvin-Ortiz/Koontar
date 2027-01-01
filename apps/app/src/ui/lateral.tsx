// Las piezas del panel lateral: el fondo con la cinta del logo, la ficha que viaja hasta la sección
// donde estás y la tecla que hace lo mismo que el botón.
import { fondoLateral } from '@koontar/tokens';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Animated, Platform, View, type ViewStyle } from 'react-native';

import { Texto } from './componentes';
import { Deriva, useSuave } from './movimiento';
import { useTema } from './tema';
import { useVentana } from './ventana';

const TODO = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

// Pliegues de vidrio ahumado, generados con IA; los prepara Branding/fondos/capas.py.
const PLIEGUES = [
  require('../../assets/fondos/panel-2.webp'),
  require('../../assets/fondos/panel-1.webp'),
] as const;

/**
 * El fondo del panel: un azul noche sobrio y dos pliegues de vidrio que se mecen tan despacio que no
 * piden atención. El panel está siempre a la vista: acompaña, no compite con la pantalla.
 */
export function FondoLateral({ radio, fuerza = 1 }: { radio: number; fuerza?: number }) {
  const { alto } = useVentana();
  const [arriba, medio, abajo] = fondoLateral;
  // Ocupan la mitad de abajo, donde no hay secciones; en una ventana baja se encogen con ella.
  const h = Math.min(620, Math.round(alto * 0.66));
  const w = Math.round((h * 9) / 16);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        TODO,
        {
          borderRadius: radio,
          overflow: 'hidden',
          backgroundColor: medio,
          backgroundImage: `linear-gradient(176deg, ${arriba} 0%, ${medio} 48%, ${abajo} 100%)`,
        } as ViewStyle,
      ]}
    >
      {PLIEGUES.map((capa, i) => (
        <Deriva
          key={i}
          estilo={{ position: 'absolute', right: -w * 0.1, bottom: -h * 0.08, width: w, height: h }}
          x={i ? 7 : -9}
          y={i ? -10 : 8}
          giro={i ? 0.8 : -1}
          segundos={i ? 38 : 52}
        >
          <Image
            source={capa}
            contentFit="fill"
            style={{ width: '100%', height: '100%', opacity: (i ? 0.72 : 0.6) * fuerza }}
          />
        </Deriva>
      ))}
      {/* Un filo de luz en el borde, como el de las tarjetas en oscuro. */}
      <View
        style={[
          TODO,
          { borderRadius: radio, boxShadow: 'inset 0px 0px 0px 1px rgba(255, 255, 255, 0.07)' },
        ]}
      />
    </View>
  );
}

/** Dónde estás: viaja de una sección a otra en vez de saltar. Sin sección, se apaga. */
export function FichaElegida({ y, alto }: { y: number | null; alto: number }) {
  const t = useTema();
  const sitio = useSuave(y ?? 0);
  const luz = useSuave(y === null ? 0 : 1);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: alto,
        borderRadius: t.radio.md,
        // Un velo claro, no otro color: se ve dónde estás sin que grite.
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
        boxShadow: 'inset 0px 1px 0px rgba(255, 255, 255, 0.08)',
        opacity: luz,
        transform: [{ translateY: sitio }],
      }}
    />
  );
}

const CON_TECLADO =
  Platform.OS === 'web' &&
  typeof window !== 'undefined' &&
  !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

/** La tecla que hace lo mismo, para quien trabaja con teclado. */
export function Tecla({ children, sobreCinta }: { children: string; sobreCinta?: boolean }) {
  if (!CON_TECLADO) return null;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={{
        minWidth: 24,
        height: 24,
        paddingHorizontal: 6,
        borderRadius: 7,
        alignItems: 'center',
        justifyContent: 'center',
        // Sobre el azul del botón, más oscura que él: la letra pasa de 4.5:1.
        backgroundColor: sobreCinta ? 'rgba(0, 0, 0, 0.22)' : 'rgba(255, 255, 255, 0.13)',
      }}
    >
      <Texto rol="rotulo" tono="sobreTinta">
        {children}
      </Texto>
    </View>
  );
}
