// Cómo se mueve la app: lo que se toca cede un poco bajo el dedo, lo que llega sube y aparece,
// y las barras se llenan. Todo se apaga con "reducir movimiento".
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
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
  marca,
}: {
  children: ReactNode;
  estilo?: StyleProp<ViewStyle>;
  retraso?: number;
  sube?: number;
  marca?: string;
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
      testID={marca}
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

// ------------------------------------------------------------------ lo que anima solo

type Cuadros = Record<string, { transform?: string; opacity?: number }>;

const bucles = new Map<string, ViewStyle>();

/**
 * Un bucle de CSS: en la web lo mueve el navegador, sin gastar JavaScript en cada cuadro. Va en un
 * `View`: `Animated.View` aplana el estilo, pierde los cuadros y no se mueve nada.
 */
function bucleWeb(cuadros: Cuadros, ms: number, curva = 'ease-in-out', retraso = 0): ViewStyle {
  const clave = JSON.stringify([cuadros, ms, curva, retraso]);
  const hecho = bucles.get(clave);
  if (hecho) return hecho;
  // Solo lo entiende una hoja de estilos: escrito en línea, react-native-web lo ignora.
  const { x } = StyleSheet.create({
    x: {
      animationKeyframes: cuadros,
      animationDuration: `${ms}ms`,
      animationTimingFunction: curva,
      animationIterationCount: 'infinite',
      animationDelay: `${retraso}ms`,
    } as unknown as ViewStyle,
  });
  bucles.set(clave, x);
  return x;
}

/** Va de 0 a 1 en bucle en el teléfono. En la web no hace falta: lo hace CSS. */
function useBucle(ms: number, activo: boolean, lineal = false): Animated.Value {
  const [x] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!activo || !nativo) return;
    const a = Animated.loop(
      Animated.timing(x, {
        toValue: 1,
        duration: ms,
        easing: lineal ? Easing.linear : Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    a.start();
    return () => a.stop();
  }, [x, ms, activo, lineal]);
  return x;
}

const LLENA = { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 } as const;

/**
 * Un destello que cruza su caja en la dirección en que se llena o se avanza. Es para animar: una
 * meta, un botón que invita. La caja que lo contiene recorta (`overflow: hidden`).
 */
export function Destello({
  cada = 3600,
  fuerza = 0.5,
  retraso = 0,
}: {
  cada?: number;
  fuerza?: number;
  retraso?: number;
}) {
  const t = useTema();
  const [ancho, setAncho] = useState(0);
  const x = useBucle(cada, !t.movimientoReducido);
  if (t.movimientoReducido) return null;
  const brillo = {
    backgroundImage: `linear-gradient(100deg, rgba(255,255,255,0) 0%, rgba(255,255,255,${fuerza}) 50%, rgba(255,255,255,0) 100%)`,
  };
  if (!nativo) {
    return (
      <View pointerEvents="none" style={LLENA}>
        <View
          style={[
            { position: 'absolute', top: 0, bottom: 0, left: 0, width: '50%' },
            brillo,
            bucleWeb(
              {
                '0%': { transform: 'translateX(-110%)' },
                '45%': { transform: 'translateX(210%)' },
                '100%': { transform: 'translateX(210%)' },
              },
              cada,
              'cubic-bezier(.4,0,.2,1)',
              retraso,
            ),
          ]}
        />
      </View>
    );
  }
  return (
    <Animated.View
      pointerEvents="none"
      style={LLENA}
      onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
    >
      <Animated.View
        style={[
          { position: 'absolute', top: 0, bottom: 0, left: 0, width: '50%' },
          brillo,
          {
            transform: [
              {
                translateX: x.interpolate({
                  inputRange: [0, 0.45, 1],
                  outputRange: [-ancho * 0.6, ancho * 1.05, ancho * 1.05],
                }),
              },
            ],
          },
        ]}
      />
    </Animated.View>
  );
}

/**
 * Va y viene, muy despacio, alrededor de su sitio: para un dibujo de fondo que no se repite. Lo que
 * lleva dentro tiene que sobrar por los lados, o se vería dónde acaba.
 */
export function Deriva({
  children,
  estilo,
  x = 0,
  y = 0,
  giro = 0,
  segundos,
}: {
  children: ReactNode;
  estilo?: StyleProp<ViewStyle>;
  /** Cuánto se aparta hacia cada lado, en puntos. */
  x?: number;
  y?: number;
  /** Cuánto se inclina hacia cada lado, en grados. */
  giro?: number;
  /** Lo que tarda en ir y volver. */
  segundos: number;
}) {
  const t = useTema();
  const v = useBucle(segundos * 1000, !t.movimientoReducido, true);
  if (t.movimientoReducido) return <View style={estilo}>{children}</View>;
  if (!nativo) {
    const en = (s: number) => `translate3d(${x * s}px, ${y * s}px, 0) rotate(${giro * s}deg)`;
    return (
      <View
        style={[
          estilo,
          bucleWeb(
            {
              '0%': { transform: en(-1) },
              '50%': { transform: en(1) },
              '100%': { transform: en(-1) },
            },
            segundos * 1000,
          ),
        ]}
      >
        {children}
      </View>
    );
  }
  const tramo = { inputRange: [0, 0.5, 1] };
  return (
    <Animated.View
      style={[
        estilo,
        {
          transform: [
            { translateX: v.interpolate({ ...tramo, outputRange: [-x, x, -x] }) },
            { translateY: v.interpolate({ ...tramo, outputRange: [-y, y, -y] }) },
            {
              rotate: v.interpolate({
                ...tramo,
                outputRange: [`${-giro}deg`, `${giro}deg`, `${-giro}deg`],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Una tira con la misma pieza dos veces que corre de lado sin parar: al terminar la primera ya
 * está la segunda en su sitio, y no se ve el salto. Con `segundos` negativo va hacia la derecha.
 */
export function Corre({
  children,
  ancho,
  segundos,
}: {
  children: ReactNode;
  /** El ancho de una de las dos piezas. */
  ancho: number;
  segundos: number;
}) {
  const t = useTema();
  const ms = Math.abs(segundos) * 1000;
  const x = useBucle(ms, !t.movimientoReducido, true);
  const [de, a] = segundos > 0 ? [0, -ancho] : [-ancho, 0];
  const tira = {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: ancho * 2,
    flexDirection: 'row',
  } as const;
  if (!nativo || t.movimientoReducido)
    return (
      <View
        style={[
          tira,
          !t.movimientoReducido &&
            bucleWeb(
              segundos > 0
                ? {
                    '0%': { transform: 'translate3d(0,0,0)' },
                    '100%': { transform: 'translate3d(-50%,0,0)' },
                  }
                : {
                    '0%': { transform: 'translate3d(-50%,0,0)' },
                    '100%': { transform: 'translate3d(0,0,0)' },
                  },
              ms,
              'linear',
            ),
        ]}
      >
        {children}
      </View>
    );
  return (
    <Animated.View
      style={[
        tira,
        {
          transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [de, a] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Un anillo que se abre y se apaga detrás de lo que hay que tocar. */
export function Onda({
  radio,
  color,
  cada = 2600,
}: {
  radio: number;
  color: string;
  cada?: number;
}) {
  const t = useTema();
  const x = useBucle(cada, !t.movimientoReducido);
  if (t.movimientoReducido) return null;
  const base = { ...LLENA, borderRadius: radio, borderWidth: 2, borderColor: color };
  if (!nativo)
    return (
      <View
        pointerEvents="none"
        style={[
          base,
          bucleWeb(
            {
              '0%': { transform: 'scale(1)', opacity: 0.7 },
              '60%': { transform: 'scale(1.42)', opacity: 0 },
              '100%': { transform: 'scale(1.42)', opacity: 0 },
            },
            cada,
            'ease-out',
          ),
        ]}
      />
    );
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        base,
        {
          opacity: x.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.7, 0, 0] }),
          transform: [
            { scale: x.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1.42, 1.42] }) },
          ],
        },
      ]}
    />
  );
}

/** Unas barras que suben y bajan: el micrófono está oyendo. */
export function Voz({ color }: { color: string }) {
  const t = useTema();
  return (
    <View
      aria-hidden
      style={{ flexDirection: 'row', alignItems: 'center', gap: 3, width: 27, height: 20 }}
    >
      {[0.45, 0.8, 1, 0.65, 0.35].map((alto, i) => (
        <View
          key={i}
          style={[
            { width: 3, height: 20 * alto, borderRadius: 2, backgroundColor: color },
            t.movimientoReducido || nativo
              ? null
              : bucleWeb(
                  {
                    '0%': { transform: 'scaleY(.35)' },
                    '50%': { transform: 'scaleY(1)' },
                    '100%': { transform: 'scaleY(.35)' },
                  },
                  820 + i * 90,
                  'ease-in-out',
                  i * -170,
                ),
          ]}
        />
      ))}
    </View>
  );
}

/** Algo que flota muy despacio, para que una pantalla quieta no parezca muerta. */
export function Flota({
  children,
  alto = 5,
  cada = 5200,
  retraso = 0,
  estilo,
}: {
  children: ReactNode;
  alto?: number;
  cada?: number;
  retraso?: number;
  estilo?: StyleProp<ViewStyle>;
}) {
  const t = useTema();
  const x = useBucle(cada, !t.movimientoReducido);
  if (t.movimientoReducido) return <Animated.View style={estilo}>{children}</Animated.View>;
  const Caja = nativo ? Animated.View : View;
  return (
    <Caja
      style={[
        estilo,
        nativo
          ? {
              transform: [
                {
                  translateY: x.interpolate({
                    inputRange: [0, 0.5, 1],
                    outputRange: [0, -alto, 0],
                  }),
                },
              ],
            }
          : bucleWeb(
              {
                '0%': { transform: 'translateY(0px)' },
                '50%': { transform: `translateY(-${alto}px)` },
                '100%': { transform: 'translateY(0px)' },
              },
              cada,
              'ease-in-out',
              retraso,
            ),
      ]}
    >
      {children}
    </Caja>
  );
}

/** Da un salto corto cuando pasa a estar activo: el icono de la pestaña que se acaba de tocar. */
export function Brinca({ activo, children }: { activo: boolean; children: ReactNode }) {
  const { movimientoReducido } = useTema();
  const [x] = useState(() => new Animated.Value(1));
  const primera = useRef(true);
  useEffect(() => {
    if (primera.current || !activo || movimientoReducido) {
      primera.current = false;
      return;
    }
    x.setValue(0.72);
    const a = Animated.spring(x, {
      toValue: 1,
      friction: 4,
      tension: 160,
      useNativeDriver: nativo,
    });
    a.start();
    return () => a.stop();
  }, [activo, movimientoReducido, x]);
  return <Animated.View style={{ transform: [{ scale: x }] }}>{children}</Animated.View>;
}

/** De 0 a 1 una sola vez, para dibujar un gráfico. Vuelve a empezar cuando cambia `clave`. */
export function useEntrada(ms = 720, clave: string | number = ''): number {
  const { movimientoReducido } = useTema();
  const [x, setX] = useState(0);
  useEffect(() => {
    if (movimientoReducido) return;
    let cuadro = 0;
    let inicio = 0;
    const paso = (ahora: number) => {
      if (!inicio) inicio = ahora;
      const k = Math.min(1, (ahora - inicio) / ms);
      setX(1 - (1 - k) ** 3);
      if (k < 1) cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [ms, clave, movimientoReducido]);
  return movimientoReducido ? 1 : x;
}

/** Un número que corre desde el que había hasta el nuevo. Al terminar es exactamente el nuevo. */
export function useConteo(final: number, ms = 750): { valor: number; quieto: boolean } {
  const { movimientoReducido } = useTema();
  const [valor, setValor] = useState(0);
  const ultimo = useRef(0);
  const quieta = movimientoReducido || !Number.isFinite(final);
  useEffect(() => {
    if (quieta) {
      ultimo.current = final;
      return;
    }
    const desde = ultimo.current;
    if (desde === final) return;
    let cuadro = 0;
    let inicio = 0;
    const paso = (ahora: number) => {
      if (!inicio) inicio = ahora;
      const k = Math.min(1, (ahora - inicio) / ms);
      const v = k === 1 ? final : desde + (final - desde) * (1 - (1 - k) ** 4);
      ultimo.current = v;
      setValor(v);
      if (k < 1) cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [final, ms, quieta]);
  return quieta ? { valor: final, quieto: true } : { valor, quieto: valor === final };
}
