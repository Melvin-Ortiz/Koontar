// Mover un monto con el dedo, el ratón o las flechas y ver al momento qué cambia. Para los
// "¿y si…?": no guarda nada por sí solo.
import { useRef, useState } from 'react';
import { PanResponder, Platform, View } from 'react-native';

import { BotonIcono } from './componentes';
import { hapticos } from './hapticos';
import { useTema } from './tema';

const BOLA = 24;
const ALTO = 44;

export function Deslizador({
  etiqueta,
  lectura,
  valor,
  min,
  max,
  paso,
  alCambiar,
}: {
  etiqueta: string;
  /** Lo que se lee de ese valor: "RD$ 17,000 al mes". */
  lectura: string;
  valor: number;
  min: number;
  max: number;
  paso: number;
  alCambiar: (v: number) => void;
}) {
  const t = useTema();
  const [ancho, setAncho] = useState(0);
  const [foco, setFoco] = useState(false);
  const borde = useRef(0);
  const util = Math.max(1, ancho - BOLA);
  const acota = (v: number) => Math.min(max, Math.max(min, v));
  const poner = (v: number) => {
    const x = acota(v);
    if (x === valor) return;
    hapticos.toque();
    alCambiar(x);
  };
  // De paso en paso se pega a los montos redondos, aunque el de partida no lo fuera.
  const mover = (pasos: number) =>
    poner(
      pasos > 0
        ? (Math.floor(valor / paso + 1e-6) + pasos) * paso
        : (Math.ceil(valor / paso - 1e-6) + pasos) * paso,
    );
  const enX = (x: number) => {
    const f = Math.min(1, Math.max(0, (x - BOLA / 2) / util));
    poner(f === 1 ? max : f === 0 ? min : Math.round((min + f * (max - min)) / paso) * paso);
  };
  const gestos = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderTerminationRequest: (_, g) => Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderGrant: (e) => {
      borde.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
      enX(e.nativeEvent.locationX);
    },
    onPanResponderMove: (e) => enX(e.nativeEvent.pageX - borde.current),
  });
  const lugar = max > min ? ((acota(valor) - min) / (max - min)) * util : 0;
  const teclas = (e: { key: string; preventDefault?: () => void }) => {
    const hace: Record<string, () => void> = {
      ArrowRight: () => mover(1),
      ArrowUp: () => mover(1),
      ArrowLeft: () => mover(-1),
      ArrowDown: () => mover(-1),
      PageUp: () => mover(5),
      PageDown: () => mover(-5),
      Home: () => poner(min),
      End: () => poner(max),
    };
    const f = hace[e.key];
    if (!f) return;
    e.preventDefault?.();
    f();
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.xs }}>
      <BotonIcono icono="minus" etiqueta="Menos" alPresionar={() => mover(-1)} />
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={etiqueta}
        accessibilityValue={{ min, max, now: valor, text: lectura }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => mover(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
        {...gestos.panHandlers}
        {...((Platform.OS === 'web'
          ? {
              tabIndex: 0,
              'aria-valuemin': min,
              'aria-valuemax': max,
              'aria-valuenow': valor,
              'aria-valuetext': lectura,
              onKeyDown: teclas,
              onFocus: () => setFoco(true),
              onBlur: () => setFoco(false),
            }
          : null) as object)}
        style={[
          { flex: 1, height: ALTO, justifyContent: 'center' },
          Platform.OS === 'web'
            ? ({ cursor: 'pointer', touchAction: 'pan-y', outlineStyle: 'none' } as object)
            : null,
        ]}
      >
        <View
          pointerEvents="none"
          style={{ height: 8, borderRadius: 4, backgroundColor: t.c.control, overflow: 'hidden' }}
        >
          <View
            style={{
              width: lugar + BOLA / 2,
              height: 8,
              borderRadius: 4,
              backgroundColor: t.c.primario,
            }}
          />
        </View>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: lugar,
            width: BOLA,
            height: BOLA,
            borderRadius: BOLA / 2,
            borderWidth: 3,
            borderColor: t.c.primario,
            backgroundColor: t.c.elevada,
            boxShadow: foco ? `0px 0px 0px 4px ${t.c.primarioSuave}` : t.sombra.control,
          }}
        />
      </View>
      <BotonIcono icono="plus" etiqueta="Más" alPresionar={() => mover(1)} />
    </View>
  );
}
