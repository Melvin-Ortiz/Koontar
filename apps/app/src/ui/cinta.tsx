// Los fondos de Koontar: el de las tarjetas de montos, que se mueve, y el del botón de registrar.
import type { TonoPanel } from '@koontar/tokens';
import { Image } from 'expo-image';
import { useId, useState } from 'react';
import { View, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Corre } from './movimiento';
import { useTema } from './tema';

/** Un id que se puede usar dentro de url(#...). */
function useIdSvg() {
  return `k${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
}

const TODO = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

// Cada fondo son dos capas transparentes que se repiten a lo ancho sin costura. Las prepara
// Branding/fondos/monta.py; aquí solo se colocan y se mueven.
const CAPAS: Record<TonoPanel, readonly [number, number]> = {
  inicio: [
    require('../../assets/fondos/inicio-1.webp'),
    require('../../assets/fondos/inicio-2.webp'),
  ],
  patrimonio: [
    require('../../assets/fondos/patrimonio-1.webp'),
    require('../../assets/fondos/patrimonio-2.webp'),
  ],
  viaje: [require('../../assets/fondos/viaje-1.webp'), require('../../assets/fondos/viaje-2.webp')],
  base: [require('../../assets/fondos/base-1.webp'), require('../../assets/fondos/base-2.webp')],
};

/** Segundos que tarda cada capa en dar la vuelta. Negativo: va al revés, para que se trencen. */
const VUELTA: Record<TonoPanel, readonly [number, number]> = {
  inicio: [46, -36],
  patrimonio: [74, 42],
  // Las nubes pasan despacio por debajo de las rutas.
  viaje: [58, 96],
  base: [50, -38],
};

/** Un color `#RRGGBB` con transparencia. */
const conAlfa = (color: string, alfa: number) =>
  `${color}${Math.round(alfa * 255)
    .toString(16)
    .padStart(2, '0')}`;

/**
 * El fondo de una tarjeta de montos, siempre en movimiento: en Inicio, las cintas del logo; en
 * Patrimonio, lomas que suben; en un viaje, nubes al atardecer con rutas de avión; en las demás, el
 * grabado de un billete. Con "reducir movimiento"
 * se queda quieto.
 */
export function FondoPanel({
  tono = 'base',
  centrada = false,
}: {
  tono?: TonoPanel;
  /** Lo escrito va al centro de la tarjeta, no a la izquierda. */
  centrada?: boolean;
}) {
  const t = useTema();
  const [{ w, h }, setCaja] = useState({ w: 0, h: 0 });
  const [arriba, abajo, medio] = t.c.paneles[tono];
  // Más ancha que la tarjeta, para que nunca se vean dos copias enteras a la vez.
  const pieza = Math.round(Math.max(w * 1.15, h * 2.3));
  // Hasta aquí llega lo escrito, en puntos: ocupa lo mismo en un teléfono que en una computadora.
  const texto = Math.round(centrada ? Math.max(268, w / 2 + 130) : 268);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setCaja({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={[
        TODO,
        {
          overflow: 'hidden',
          backgroundColor: medio,
          backgroundImage: `linear-gradient(155deg, ${arriba} 0%, ${medio} 52%, ${abajo} 100%)`,
        } as ViewStyle,
      ]}
    >
      {w > 0
        ? CAPAS[tono].map((capa, i) => (
            <Corre key={i} ancho={pieza} segundos={VUELTA[tono][i]!}>
              {[0, 1].map((x) => (
                <Image
                  key={x}
                  source={capa}
                  contentFit="fill"
                  style={{ width: pieza, height: '100%' }}
                />
              ))}
            </Corre>
          ))
        : null}
      {/* Donde están las cifras, el dibujo se apaga para que se lean. */}
      <View
        style={[
          TODO,
          {
            backgroundImage: `linear-gradient(90deg, ${conAlfa(medio, 0.88)} 0px, ${conAlfa(medio, 0.8)} ${texto}px, ${conAlfa(medio, 0.42)} ${texto + 110}px, ${conAlfa(medio, 0)} ${texto + 290}px)`,
          } as ViewStyle,
        ]}
      />
    </View>
  );
}

/** El degradado de la cinta llenando su caja, para el botón de registrar. */
export function FondoCinta({
  radio,
  ancho,
}: {
  radio: number;
  /** En un botón largo con su nombre, el celeste queda para el final: lo escrito se lee. */
  ancho?: boolean;
}) {
  const t = useTema();
  const id = useIdSvg();
  const [a, b, c] = t.c.cinta;
  return (
    <View pointerEvents="none" style={[TODO, { borderRadius: radio, overflow: 'hidden' }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor={a} />
            <Stop offset={ancho ? 0.8 : 0.6} stopColor={b} />
            <Stop offset={ancho ? 1.6 : 1.1} stopColor={c} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** Desvanece el contenido que pasa por debajo de la barra de abajo. */
export function Desvanecido({ alto }: { alto: number }) {
  const t = useTema();
  const id = useIdSvg();
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: alto }}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={t.c.fondo} stopOpacity="0" />
            <Stop offset="0.7" stopColor={t.c.fondo} stopOpacity="0.96" />
            <Stop offset="1" stopColor={t.c.fondo} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
