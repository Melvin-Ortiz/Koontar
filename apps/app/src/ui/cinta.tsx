// La cinta del logo dentro de la app: el relieve de la tarjeta principal y el fondo del botón
// de registrar. Es el único degradado de Koontar.
import { useId, useState } from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { useTema } from './tema';

/** Un id que se puede usar dentro de url(#...). */
function useIdSvg() {
  return `k${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
}

const TODO = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

/** Tinta con luz arriba y dos dobleces de la cinta que entran por la esquina. */
export function RelieveTinta() {
  const t = useTema();
  const id = useIdSvg();
  const [caja, setCaja] = useState({ w: 0, h: 0 });
  const [a, b, c] = t.c.cinta;
  const lado = Math.min(260, Math.max(170, caja.w * 0.52));
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setCaja({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={TODO}
    >
      {caja.w > 0 ? (
        <>
          <Svg width={caja.w} height={caja.h} style={TODO}>
            <Defs>
              <LinearGradient id={`${id}f`} x1="0" y1="0" x2="0.35" y2="1">
                <Stop offset="0" stopColor={t.c.tintaAlta} />
                <Stop offset="1" stopColor={t.c.tinta} />
              </LinearGradient>
            </Defs>
            <Rect width={caja.w} height={caja.h} fill={`url(#${id}f)`} />
          </Svg>
          <Svg
            width={lado}
            height={lado}
            viewBox="0 0 200 200"
            style={{ position: 'absolute', top: 0, right: 0 }}
          >
            <Defs>
              <LinearGradient id={`${id}a`} x1="0" y1="0" x2="1" y2="0.6">
                <Stop offset="0" stopColor={a} stopOpacity="0" />
                <Stop offset="0.55" stopColor={b} stopOpacity="0.55" />
                <Stop offset="1" stopColor={c} stopOpacity="0.95" />
              </LinearGradient>
              <LinearGradient id={`${id}b`} x1="1" y1="0" x2="0.4" y2="1">
                <Stop offset="0" stopColor={b} stopOpacity="0.9" />
                <Stop offset="1" stopColor={a} stopOpacity="0" />
              </LinearGradient>
            </Defs>
            <Path
              d="M200 62 C168 74 150 104 146 150 C144 170 138 188 126 200 L176 200 C186 186 190 168 192 150 C194 134 196 124 200 118 Z"
              fill={`url(#${id}b)`}
            />
            <Path
              d="M56 0 C92 4 120 20 142 44 C160 64 178 74 200 76 L200 26 C188 24 178 18 168 8 L160 0 Z"
              fill={`url(#${id}a)`}
            />
          </Svg>
        </>
      ) : null}
    </View>
  );
}

/** El degradado de la cinta llenando su caja, para el botón de registrar. */
export function FondoCinta({ radio }: { radio: number }) {
  const t = useTema();
  const id = useIdSvg();
  const [a, b, c] = t.c.cinta;
  return (
    <View pointerEvents="none" style={[TODO, { borderRadius: radio, overflow: 'hidden' }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor={a} />
            <Stop offset="0.6" stopColor={b} />
            <Stop offset="1.1" stopColor={c} />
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
