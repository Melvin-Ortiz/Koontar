// Los fondos dibujados de Koontar: el de las tarjetas de montos (el grabado de un billete, con la
// cinta del logo en Inicio) y el del botón de registrar.
import type { TonoPanel } from '@koontar/tokens';
import { useId, useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useTema } from './tema';

/** Un id que se puede usar dentro de url(#...). */
function useIdSvg() {
  return `k${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
}

const TODO = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

type Punto = readonly [number, number];

/** Una curva suave que pasa por los puntos (Catmull-Rom pasada a Bézier). */
function curva(pts: readonly Punto[]): string {
  const n = (x: number) => x.toFixed(1);
  let d = `M${n(pts[0]![0])} ${n(pts[0]![1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[i]!;
    const c = pts[i + 1]!;
    const e = pts[Math.min(pts.length - 1, i + 2)]!;
    d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
  }
  return d;
}

/**
 * El grabado de un billete: líneas finas que viajan juntas, se cruzan y se abren hacia la derecha.
 * `k` va de 0 a 1 y dice cuál de las líneas es.
 */
function hebra(w: number, h: number, k: number): Punto[] {
  const pts: Punto[] = [];
  for (let i = 0; i <= 12; i++) {
    const x = i / 12;
    const abre = 0.12 + 0.88 * x ** 1.6;
    const centro = 0.98 - 0.62 * x ** 1.35;
    const onda = Math.sin(x * 5.4 + k * 2.6) * 0.17 * abre;
    pts.push([w * (-0.04 + 1.1 * x), h * (centro + (k - 0.5) * 0.62 * abre + onda)]);
  }
  return pts;
}

/** Lomas que suben hacia la derecha: lo que se junta mes a mes. */
function loma(w: number, h: number, k: number): Punto[] {
  const pts: Punto[] = [];
  for (let i = 0; i <= 10; i++) {
    const x = i / 10;
    const sube = 0.34 + 0.5 * (1 - k) * x ** 1.5 + 0.1 * (1 - k);
    pts.push([
      w * (-0.05 + 1.12 * x),
      h * (1.12 - sube - 0.055 * Math.sin(x * 6.2 + k * 4.2) * (0.4 + x)),
    ]);
  }
  return pts;
}

/**
 * El fondo de una tarjeta de montos. Tres versiones de la misma pieza: Inicio lleva la cinta del
 * logo sobre el grabado; Patrimonio, las lomas que suben; las demás, solo el grabado.
 */
export function FondoPanel({ tono = 'base' }: { tono?: TonoPanel }) {
  const t = useTema();
  const id = useIdSvg();
  const [{ w, h }, setCaja] = useState({ w: 0, h: 0 });
  const [arriba, abajo, medio, luz, luz2] = t.c.paneles[tono];
  const u = (x: string) => `url(#${id}${x})`;
  const dibujo = useMemo(() => {
    if (w === 0) return null;
    const lineas = tono === 'patrimonio' ? 0 : tono === 'inicio' ? 15 : 12;
    const hebras = Array.from({ length: lineas }, (_, i) =>
      curva(hebra(w, h, i / Math.max(1, lineas - 1))),
    );
    const banda = (de: number, a: number) => {
      const ida = hebra(w, h, de);
      const vuelta = hebra(w, h, a).reverse();
      return `${curva(ida)}L${vuelta[0]![0].toFixed(1)} ${vuelta[0]![1].toFixed(1)}${curva(vuelta).replace(/^M[^C]+/, '')}Z`;
    };
    const lomas =
      tono === 'patrimonio'
        ? [0, 0.34, 0.68, 1].map((k) => {
            const c = curva(loma(w, h, k));
            return { linea: c, area: `${c}L${(w * 1.1).toFixed(1)} ${h + 4}L-10 ${h + 4}Z` };
          })
        : [];
    return { hebras, cinta: tono === 'inicio' ? [banda(0.1, 0.44), banda(0.44, 0.72)] : [], lomas };
  }, [w, h, tono]);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setCaja({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={[TODO, { backgroundColor: medio }]}
    >
      {dibujo ? (
        <Svg width={w} height={h} style={TODO}>
          <Defs>
            <LinearGradient id={`${id}f`} x1="0" y1="0" x2="0.55" y2="1">
              <Stop offset="0" stopColor={arriba} />
              <Stop offset="0.5" stopColor={medio} />
              <Stop offset="1" stopColor={abajo} />
            </LinearGradient>
            <RadialGradient
              id={`${id}l`}
              cx={w * 0.94}
              cy={h * 0.04}
              rx={w * 0.5}
              ry={Math.max(h * 0.8, 120)}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={luz} stopOpacity={0.5} />
              <Stop offset="1" stopColor={luz} stopOpacity={0} />
            </RadialGradient>
            <RadialGradient
              id={`${id}m`}
              cx={w * 0.66}
              cy={h * 1.12}
              rx={w * 0.55}
              ry={h * 0.7}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={luz2} stopOpacity={0.38} />
              <Stop offset="1" stopColor={luz2} stopOpacity={0} />
            </RadialGradient>
            {/* Lo dibujado nace a mitad de la tarjeta: a la izquierda están las cifras. */}
            <LinearGradient
              id={`${id}h`}
              x1="0"
              y1="0"
              x2={w}
              y2="0"
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0.3" stopColor={luz} stopOpacity={0} />
              <Stop offset="0.72" stopColor={luz2} stopOpacity={0.34} />
              <Stop offset="1" stopColor={luz} stopOpacity={0.62} />
            </LinearGradient>
            <LinearGradient
              id={`${id}a`}
              x1="0"
              y1="0"
              x2={w}
              y2="0"
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0.42" stopColor={t.c.cinta[0]} stopOpacity={0} />
              <Stop offset="0.78" stopColor={t.c.cinta[1]} stopOpacity={0.72} />
              <Stop offset="1" stopColor={t.c.cinta[2]} stopOpacity={0.95} />
            </LinearGradient>
            <LinearGradient
              id={`${id}b`}
              x1="0"
              y1="0"
              x2={w}
              y2="0"
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0.5" stopColor={abajo} stopOpacity={0} />
              <Stop offset="0.84" stopColor={t.c.cinta[0]} stopOpacity={0.75} />
              <Stop offset="1" stopColor={t.c.cinta[1]} stopOpacity={0.6} />
            </LinearGradient>
            <LinearGradient
              id={`${id}c`}
              x1="0"
              y1="0"
              x2={w}
              y2="0"
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0.28" stopColor={luz2} stopOpacity={0} />
              <Stop offset="1" stopColor={luz} stopOpacity={0.3} />
            </LinearGradient>
          </Defs>
          <Rect width={w} height={h} fill={u('f')} />
          <Rect width={w} height={h} fill={u('l')} />
          <Rect width={w} height={h} fill={u('m')} />
          {dibujo.cinta.map((d, i) => (
            <Path key={i} d={d} fill={u(i ? 'b' : 'a')} />
          ))}
          {dibujo.lomas.map((x, i) => (
            <G key={i}>
              <Path d={x.area} fill={u('c')} />
              <Path d={x.linea} fill="none" stroke={u('h')} strokeWidth={1.2} />
            </G>
          ))}
          {dibujo.hebras.map((d, i) => (
            <Path key={i} d={d} fill="none" stroke={u('h')} strokeWidth={0.9} />
          ))}
          {/* El filo de arriba, donde pega la luz. */}
          <Path d={`M28 0.6H${w - 28}`} stroke={luz} strokeOpacity={0.45} strokeWidth={1.2} />
        </Svg>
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
