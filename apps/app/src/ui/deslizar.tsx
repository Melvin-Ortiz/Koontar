// Deslizar una fila con el dedo: a la izquierda borra, a la derecha repite. Es un atajo: las dos
// acciones están también, con su nombre, al abrir la fila y en el menú del lector de pantalla.
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Platform, View, type ViewStyle } from 'react-native';

import { Texto } from './componentes';
import { hapticos } from './hapticos';
import { Icono, type NombreIcono } from './iconos';
import { useTema } from './tema';

export type AccionDeslizar = {
  etiqueta: string;
  icono: NombreIcono;
  tono: 'peligro' | 'primario';
  alSoltar: () => void;
};

/** Cuánto hay que arrastrar para que cuente al soltar. */
const UMBRAL = 88;
const TOPE = 132;

type Lado = 'izquierda' | 'derecha';
type Acciones = Partial<Record<Lado, AccionDeslizar>>;

/** El arrastre vive fuera del dibujo: la fila se dibuja varias veces en mitad del gesto. */
function crearGestos(setLado: (l: Lado | null) => void, setLista: (si: boolean) => void) {
  const x = new Animated.Value(0);
  let acciones: Acciones = {};
  let pasada = false;
  const deDonde = (dx: number): Lado => (dx < 0 ? 'izquierda' : 'derecha');
  const volver = () => {
    Animated.spring(x, { toValue: 0, speed: 24, bounciness: 4, useNativeDriver: false }).start(() =>
      setLado(null),
    );
    pasada = false;
    setLista(false);
  };
  const { panHandlers } = PanResponder.create({
    // Solo un arrastre claramente horizontal: subir y bajar la lista sigue siendo de la lista.
    onMoveShouldSetPanResponderCapture: (_, g) =>
      Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 2 && !!acciones[deDonde(g.dx)],
    onPanResponderMove: (_, g) => {
      const l = deDonde(g.dx);
      if (!acciones[l]) return x.setValue(0);
      setLado(l);
      // Pasado el punto, cuesta más: se siente que ya está.
      const largo = Math.abs(g.dx);
      const d = largo > UMBRAL ? Math.min(TOPE, UMBRAL + (largo - UMBRAL) / 3) : largo;
      x.setValue(Math.sign(g.dx) * d);
      if (largo >= UMBRAL !== pasada) {
        pasada = !pasada;
        setLista(pasada);
        if (pasada) hapticos.impacto();
      }
    },
    onPanResponderRelease: (_, g) => {
      const a = acciones[deDonde(g.dx)];
      volver();
      if (a && Math.abs(g.dx) >= UMBRAL) a.alSoltar();
    },
    onPanResponderTerminate: volver,
    onPanResponderTerminationRequest: () => false,
  });
  return { x, panHandlers, poner: (a: Acciones) => void (acciones = a) };
}

export function Deslizar({
  izquierda,
  derecha,
  children,
}: {
  /** Al deslizar hacia la izquierda. */
  izquierda?: AccionDeslizar;
  /** Al deslizar hacia la derecha. */
  derecha?: AccionDeslizar;
  children: ReactNode;
}) {
  const t = useTema();
  const [lado, setLado] = useState<Lado | null>(null);
  const [lista, setLista] = useState(false);
  const [gestos] = useState(() => crearGestos(setLado, setLista));
  const { x } = gestos;
  useEffect(() => gestos.poner({ izquierda, derecha }));

  if (!izquierda && !derecha) return <>{children}</>;
  const a = lado ? { izquierda, derecha }[lado] : undefined;
  const fondo = a?.tono === 'peligro' ? t.c.peligroSuave : t.c.primarioSuave;
  const tinta = a?.tono === 'peligro' ? t.c.peligro : t.c.primario;
  return (
    <View
      style={[
        { overflow: 'hidden' },
        // El navegador se queda con subir y bajar; el lado es nuestro.
        Platform.OS === 'web' ? ({ touchAction: 'pan-y' } as unknown as ViewStyle) : null,
      ]}
      {...gestos.panHandlers}
    >
      {a ? (
        <View
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: fondo,
            flexDirection: lado === 'izquierda' ? 'row-reverse' : 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: t.esp.lg,
          }}
        >
          <Icono nombre={a.icono} tamano={22} color={tinta} peso={lista ? 'fill' : 'regular'} />
          {lista ? (
            <Texto rol="etiqueta" color={tinta}>
              {a.etiqueta}
            </Texto>
          ) : null}
        </View>
      ) : null}
      <Animated.View style={{ transform: [{ translateX: x }], backgroundColor: t.c.superficie }}>
        {children}
      </Animated.View>
    </View>
  );
}
