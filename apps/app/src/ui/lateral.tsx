// Las piezas del panel lateral: el fondo con la cinta del logo, la ficha que viaja hasta la sección
// donde estás y la tecla que hace lo mismo que el botón.
import { fondoLateral } from '@koontar/tokens';
import { useId, type ReactNode } from 'react';
import { Animated, Platform, View, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { FondoCinta } from './cinta';
import { Texto } from './componentes';
import { useSuave } from './movimiento';
import { useTema } from './tema';
import { useVentana } from './ventana';

const TODO = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

/** Una curva que cruza el panel: punto de salida, dos de control y el de llegada. */
type Curva = readonly [number, number, number, number, number, number, number, number];

const traza = (c: Curva) => `M${c[0]} ${c[1]}C${c.slice(2).join(' ')}`;
const banda = (a: Curva, b: Curva) =>
  `${traza(a)}L${b[6]} ${b[7]}C${b[4]} ${b[5]} ${b[2]} ${b[3]} ${b[0]} ${b[1]}Z`;
/** Los hilos de la cinta: curvas intermedias entre un borde y el otro. */
const hilos = (a: Curva, b: Curva, n: number) =>
  Array.from({ length: n }, (_, i) =>
    traza(a.map((v, k) => +(v + (b[k]! - v) * (i / (n - 1))).toFixed(1)) as unknown as Curva),
  ).join('');

// La cinta sube como el brazo de la K y otra la cruza por debajo.
const SUBE: [Curva, Curva] = [
  [-20, 470, 70, 440, 120, 250, 272, 150],
  [-20, 560, 110, 540, 170, 360, 272, 300],
];
const CRUZA: [Curva, Curva] = [
  [-20, 380, 90, 430, 150, 470, 272, 330],
  [-20, 440, 80, 500, 180, 540, 272, 470],
];
const DIBUJO = {
  sube: banda(...SUBE),
  cruza: banda(...CRUZA),
  hilos: hilos(...SUBE, 9),
};

/** El fondo del panel. Se queda quieto: el panel está siempre a la vista. */
export function FondoLateral({ radio, fuerza = 1 }: { radio: number; fuerza?: number }) {
  const t = useTema();
  const { alto } = useVentana();
  const id = `l${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [a, b, c] = t.c.cinta;
  const [arriba, medio, abajo] = fondoLateral;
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
          backgroundImage: `linear-gradient(172deg, ${arriba} 0%, ${medio} 46%, ${abajo} 100%)`,
        } as ViewStyle,
      ]}
    >
      <Svg
        width={252}
        // En una ventana baja la cinta se encoge con el panel: así no sube hasta las secciones.
        height={Math.min(540, alto * 0.56)}
        viewBox="0 0 252 540"
        preserveAspectRatio="none"
        style={{ position: 'absolute', right: 0, bottom: -24, opacity: fuerza }}
      >
        <Defs>
          <LinearGradient id={`${id}s`} x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor={a} stopOpacity="0" />
            <Stop offset="0.55" stopColor={b} stopOpacity="0.36" />
            <Stop offset="1" stopColor={c} stopOpacity="0.62" />
          </LinearGradient>
          <LinearGradient id={`${id}c`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={c} stopOpacity="0" />
            <Stop offset="0.5" stopColor={a} stopOpacity="0.4" />
            <Stop offset="1" stopColor={t.c.tintes.verde[1]} stopOpacity="0.26" />
          </LinearGradient>
          <LinearGradient id={`${id}h`} x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor={c} stopOpacity="0" />
            <Stop offset="1" stopColor={t.c.sobreTinta} stopOpacity="0.42" />
          </LinearGradient>
        </Defs>
        <Path d={DIBUJO.sube} fill={`url(#${id}s)`} />
        <Path d={DIBUJO.cruza} fill={`url(#${id}c)`} />
        <Path d={DIBUJO.hilos} fill="none" stroke={`url(#${id}h)`} strokeWidth={0.8} />
      </Svg>
      {/* Un filo de luz en el borde, como el de las tarjetas en oscuro. */}
      <View
        style={[
          TODO,
          { borderRadius: radio, boxShadow: 'inset 0px 0px 0px 1px rgba(255, 255, 255, 0.08)' },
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
        backgroundColor: t.c.primarioSuave,
        boxShadow: 'inset 0px 1px 0px rgba(255, 255, 255, 0.14)',
        opacity: luz,
        transform: [{ translateY: sitio }],
      }}
    />
  );
}

/** La casilla del icono: la de la sección donde estás lleva la cinta del logo. */
export function CasillaIcono({ activa, children }: { activa: boolean; children: ReactNode }) {
  const t = useTema();
  return (
    <View
      style={{
        width: 32,
        height: 32,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: activa ? t.sombra.cinta : undefined,
      }}
    >
      {activa ? <FondoCinta radio={10} /> : null}
      <View style={{ zIndex: 1 }}>{children}</View>
    </View>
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
