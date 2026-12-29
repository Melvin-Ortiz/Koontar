// Cómo se mueve la app: lo que se toca cede un poco bajo el dedo, lo que llega sube y aparece,
// y las barras se llenan. Todo se apaga con "reducir movimiento".
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useTema } from './tema';

const nativo = Platform.OS !== 'web';
const PressableAnimado = Animated.createAnimatedComponent(Pressable);

export type EstadoToque = { pressed: boolean; hovered: boolean };

/** Un botón o una tarjeta que se hunde al tocarla y vuelve con un resorte. */
export function Tocable({
  estilo,
  hundir = 0.97,
  children,
  onPressIn,
  onPressOut,
  disabled,
  ...resto
}: Omit<PressableProps, 'style' | 'children'> & {
  estilo?: StyleProp<ViewStyle> | ((e: EstadoToque) => StyleProp<ViewStyle>);
  hundir?: number;
  children?: ReactNode;
}) {
  const t = useTema();
  const [escala] = useState(() => new Animated.Value(1));
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const ir = (a: number) => {
    if (t.movimientoReducido) return;
    Animated.spring(escala, {
      toValue: a,
      speed: a < 1 ? 60 : 28,
      bounciness: a < 1 ? 0 : 9,
      useNativeDriver: nativo,
    }).start();
  };
  return (
    <PressableAnimado
      {...resto}
      disabled={disabled}
      onPressIn={(e) => {
        setPressed(true);
        ir(hundir);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        ir(1);
        onPressOut?.(e);
      }}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[
        typeof estilo === 'function'
          ? estilo({ pressed: pressed && !disabled, hovered: hovered && !disabled })
          : estilo,
        { transform: [{ scale: escala }] },
      ]}
    >
      {children}
    </PressableAnimado>
  );
}

/** Lo que llega: sube unos píxeles mientras aparece. Una sola vez, al montarse. */
export function Aparece({
  children,
  estilo,
  retraso = 0,
  sube = 10,
}: {
  children: ReactNode;
  estilo?: StyleProp<ViewStyle>;
  retraso?: number;
  sube?: number;
}) {
  const t = useTema();
  const quieto = t.movimientoReducido;
  const [x] = useState(() => new Animated.Value(quieto ? 1 : 0));
  const duracion = t.mov.lento;
  useEffect(() => {
    if (quieto) {
      x.setValue(1);
      return;
    }
    const a = Animated.timing(x, {
      toValue: 1,
      duration: duracion,
      delay: retraso,
      easing: Easing.bezier(0.2, 0, 0, 1),
      useNativeDriver: nativo,
    });
    a.start();
    return () => a.stop();
  }, [x, quieto, duracion, retraso]);
  return (
    <Animated.View
      style={[
        estilo,
        {
          opacity: x,
          transform: [
            { translateY: x.interpolate({ inputRange: [0, 1], outputRange: [sube, 0] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Un valor de 0 a 1 que llega con suavidad a donde le digan (barras, selecciones). */
export function useSuave(valor: number, desdeCero = false): Animated.Value {
  const t = useTema();
  const [x] = useState(() => new Animated.Value(desdeCero && !t.movimientoReducido ? 0 : valor));
  const primera = useRef(true);
  const { movimientoReducido } = t;
  useEffect(() => {
    const espera = primera.current && desdeCero ? 160 : 0;
    primera.current = false;
    if (movimientoReducido) {
      x.setValue(valor);
      return;
    }
    const a = Animated.timing(x, {
      toValue: valor,
      duration: desdeCero ? 700 : 240,
      delay: espera,
      easing: Easing.bezier(0.2, 0, 0, 1),
      // Anima anchos y posiciones en porcentaje, que el hilo nativo no sabe mover.
      useNativeDriver: false,
    });
    a.start();
    return () => a.stop();
  }, [x, valor, desdeCero, movimientoReducido]);
  return x;
}
