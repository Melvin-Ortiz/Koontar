// Gráficos propios con SVG. Se tocan y se recorren con el dedo: arriba siempre se lee, en letras,
// lo que se está señalando. Cada uno lleva una frase que lo resume para el lector de pantalla, y
// ninguno usa el color como única pista.
import { aCentavos, acortarMonto, formatearCompacto, type TextoMonto } from '@koontar/core';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { PanResponder, Platform, Pressable, View, type LayoutChangeEvent } from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { FichaIcono, Reparto, Texto } from './componentes';
import { hapticos } from './hapticos';
import { Icono, tinteDe } from './iconos';
import { useEntrada } from './movimiento';
import { CifraTexto } from './reparto';
import { useTema, type Tema } from './tema';

const num = (m: TextoMonto) => Number(aCentavos(m)) / 100;
/** El sitio que piden las cifras del eje: con millones y signo no caben en el de siempre. */
const anchoEje = (cifras: number[]) =>
  Math.max(46, ...cifras.map((c) => 12 + formatearCompacto(String(Math.round(c))).length * 7));
const compacto = (m: TextoMonto) => formatearCompacto(String(Math.round(num(m))));

function useAncho(inicial = 0): [number, (e: LayoutChangeEvent) => void] {
  const [ancho, setAncho] = useState(inicial);
  return [ancho, (e) => setAncho(Math.max(160, Math.round(e.nativeEvent.layout.width)))];
}
function useIdSvg() {
  return `g${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
}

/**
 * Señalar con el dedo o el ratón: al tocar, al arrastrar de lado o al pasar por encima dice qué
 * punto queda más cerca. Subir y bajar la pantalla sigue siendo de la pantalla.
 */
function useSenal(cuantos: number, izq: number, util: number, alElegir: (i: number) => void) {
  // Dónde empieza el gráfico en la pantalla: se sabe al tocar, y vale mientras dure el gesto.
  const [borde, setBorde] = useState(0);
  const elegir = (x: number) => {
    if (util <= 0 || cuantos === 0) return;
    const i = Math.floor(((x - izq) / util) * cuantos);
    alElegir(Math.max(0, Math.min(cuantos - 1, i)));
  };
  const gestos = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderTerminationRequest: (_, g) => Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderGrant: (e) => {
      setBorde(e.nativeEvent.pageX - e.nativeEvent.locationX);
      hapticos.toque();
      elegir(e.nativeEvent.locationX);
    },
    onPanResponderMove: (e) => elegir(e.nativeEvent.pageX - borde),
  });
  const raton =
    Platform.OS === 'web'
      ? ({
          onMouseMove: (e: { nativeEvent: { offsetX: number } }) => elegir(e.nativeEvent.offsetX),
        } as unknown as object)
      : null;
  return { ...gestos.panHandlers, ...raton };
}

/** Un techo redondo para el eje: 47,300 da 50,000. */
function techo(max: number): number {
  if (max <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  for (const k of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (max <= k * p) return k * p;
  return max;
}

export type Serie = { nombre: string; color: string; patron?: 'solido' | 'rayado' };

const masLargo = (textos: string[]) => textos.reduce((a, b) => (b.length > a.length ? b : a), '');

/** Lo que se está señalando, en letras: siempre a la vista, sin globos que tapen el gráfico. */
function Lectura({
  titulo,
  nota,
  datos,
}: {
  titulo: string;
  nota?: ReactNode;
  datos: {
    etiqueta: string;
    valor: string;
    /** El más largo que puede salir ahí al recorrer el gráfico. */
    peor?: string;
    color?: string;
    hueco?: boolean;
  }[];
}) {
  const t = useTema();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: t.radio.md,
        backgroundColor: t.c.fondo,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Texto rol="rotulo" tono="suave">
          {titulo}
        </Texto>
        {nota}
      </View>
      <Reparto separa={10} entre={6}>
        {datos.map((d) => (
          <View key={d.etiqueta} style={{ gap: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              {d.color ? (
                <View
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 3,
                    backgroundColor: d.hueco ? 'transparent' : d.color,
                    borderWidth: d.hueco ? 2 : 0,
                    borderColor: d.color,
                  }}
                />
              ) : null}
              <Texto rol="nota" tono="tenue" lineas={1}>
                {d.etiqueta}
              </Texto>
            </View>
            <CifraTexto valor={d.valor} peor={d.peor} />
          </View>
        ))}
      </Reparto>
    </View>
  );
}

/**
 * Barras por periodo. Toca un mes y arriba se lee ese mes; la línea punteada es lo normal de la
 * última serie (lo que sueles gastar).
 */
export function GraficoBarras({
  etiquetas,
  largas,
  series,
  valores,
  resumen,
  formato = compacto,
  alto = 210,
  alElegir,
  seleccion,
  diferencia,
  cada: periodo = 'mes',
}: {
  etiquetas: string[];
  /** El nombre completo de cada periodo, para la lectura de arriba. */
  largas?: string[];
  series: Serie[];
  valores: TextoMonto[][];
  resumen: string;
  formato?: (m: TextoMonto) => string;
  alto?: number;
  alElegir?: (i: number) => void;
  seleccion?: number;
  /** Con dos series: lo que quedó de la primera menos la segunda. */
  /** Qué es cada barra, para decir el promedio. */
  cada?: 'mes' | 'día';
  diferencia?: { positiva: string; negativa: string };
}) {
  const t = useTema();
  const id = useIdSvg();
  const [ancho, alLayout] = useAncho();
  const [propia, setPropia] = useState<number | null>(null);
  const n = etiquetas.length;
  const elegido = Math.min(n - 1, seleccion ?? propia ?? n - 1);
  const elegir = (i: number) => {
    if (i === elegido) return;
    setPropia(i);
    alElegir?.(i);
  };
  const entrada = useEntrada(760, `${n}`);
  const max = techo(Math.max(0, ...valores.flat().map(num)));
  const izq = anchoEje([max * 0.5, max]);
  const arriba = 14;
  const abajo = 26;
  const util = alto - abajo - arriba;
  const senal = useSenal(n, izq, ancho - izq, elegir);
  if (n === 0) return null;
  const grupo = Math.max(1, (ancho - izq) / n);
  // En pantallas angostas los meses no caben juntos: se escribe uno sí y otro no.
  const cada = Math.max(1, Math.ceil(36 / grupo));
  const aire = series.length > 1 ? 3 : 0;
  const barra = Math.max(
    4,
    Math.min(22, (grupo * 0.66 - aire * (series.length - 1)) / series.length),
  );
  const y = (v: number) => arriba + util * (1 - v / max);
  const ultima = valores[valores.length - 1] ?? [];
  const conDato = ultima.map(num).filter((v) => v > 0);
  const media = conDato.length > 1 ? conDato.reduce((a, b) => a + b, 0) / conDato.length : 0;
  const lecturas: Parameters<typeof Lectura>[0]['datos'] = series.map((s, j) => ({
    etiqueta: s.nombre,
    valor: formato(valores[j]?.[elegido] ?? '0'),
    peor: masLargo((valores[j] ?? []).map(formato)),
    color: s.color,
    hueco: false,
  }));
  if (diferencia && series.length === 2) {
    const d = aCentavos(valores[0]?.[elegido] ?? '0') - aCentavos(valores[1]?.[elegido] ?? '0');
    const abs = d < 0n ? -d : d;
    lecturas.push({
      etiqueta: d < 0n ? diferencia.negativa : diferencia.positiva,
      valor: formato(`${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`),
      // Lo que queda nunca es más largo que lo que entró o lo que se gastó.
      peor: masLargo(valores.flat().map(formato)),
      color: d < 0n ? t.c.peligro : undefined,
      hueco: false,
    });
  }
  const recta = (x: number, w: number, v: number, base = y(0)) => {
    // Redonda arriba y plana abajo: nace del suelo.
    const h = Math.max(v > 0 ? 3 : 0, base - y(v)) * entrada;
    const r = Math.min(w / 2, 6, h);
    const top = base - h;
    return h <= 0
      ? ''
      : `M${x} ${base}V${top + r}Q${x} ${top} ${x + r} ${top}H${x + w - r}Q${x + w} ${top} ${x + w} ${top + r}V${base}Z`;
  };
  return (
    <View style={{ gap: 12 }} onLayout={alLayout}>
      <Lectura titulo={capital(largas?.[elegido] ?? etiquetas[elegido] ?? '')} datos={lecturas} />
      {ancho > 0 ? (
        <View
          accessibilityRole="adjustable"
          accessibilityLabel={resumen}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) =>
            elegir(
              Math.max(
                0,
                Math.min(n - 1, elegido + (e.nativeEvent.actionName === 'increment' ? 1 : -1)),
              ),
            )
          }
          {...senal}
          style={{ height: alto }}
        >
          <View pointerEvents="none">
            <Svg width={ancho} height={alto}>
              <Defs>
                {series.map((s, j) => (
                  <LinearGradient key={s.nombre} id={`${id}${j}`} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={s.color} stopOpacity={1} />
                    <Stop offset="1" stopColor={s.color} stopOpacity={0.62} />
                  </LinearGradient>
                ))}
                <LinearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={t.c.primario} stopOpacity={0.05} />
                  <Stop offset="1" stopColor={t.c.primario} stopOpacity={0.17} />
                </LinearGradient>
              </Defs>
              <Rect
                x={izq + grupo * elegido + 1}
                y={2}
                width={Math.max(0, grupo - 2)}
                height={alto - 4}
                rx={10}
                fill={`url(#${id}s)`}
              />
              {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                <Line
                  key={f}
                  x1={izq}
                  x2={ancho}
                  y1={y(max * f)}
                  y2={y(max * f)}
                  stroke={f === 0 ? t.c.bordeFuerte : t.c.divisor}
                  strokeDasharray={f === 0 ? undefined : '2 5'}
                  strokeWidth={1}
                />
              ))}
              {[0.5, 1].map((f) => (
                <SvgText
                  key={f}
                  x={izq - 8}
                  y={y(max * f) + 4}
                  fontSize={12}
                  fill={t.c.textoTenue}
                  textAnchor="end"
                  fontFamily={t.fuente('media')}
                >
                  {formatearCompacto(String(Math.round(max * f)))}
                </SvgText>
              ))}
              {etiquetas.map((et, i) => {
                const ancha = barra * series.length + aire * (series.length - 1);
                const x0 = izq + grupo * i + (grupo - ancha) / 2;
                const activo = i === elegido;
                return (
                  <G key={et + i}>
                    {series.map((s, j) => (
                      <Path
                        key={s.nombre}
                        d={recta(x0 + j * (barra + aire), barra, num(valores[j]?.[i] ?? '0'))}
                        fill={`url(#${id}${j})`}
                        fillOpacity={activo ? 1 : 0.5}
                      />
                    ))}
                    {activo || i % cada === (n - 1) % cada ? (
                      <SvgText
                        x={izq + grupo * i + grupo / 2}
                        y={alto - 8}
                        fontSize={13}
                        fill={activo ? t.c.primario : t.c.textoTenue}
                        textAnchor="middle"
                        fontFamily={t.fuente(activo ? 'negrita' : 'media')}
                      >
                        {et}
                      </SvgText>
                    ) : null}
                  </G>
                );
              })}
              {media > 0 ? (
                <Line
                  x1={izq}
                  x2={izq + (ancho - izq) * entrada}
                  y1={y(media)}
                  y2={y(media)}
                  stroke={t.c.aviso}
                  strokeWidth={1.6}
                  strokeDasharray="6 5"
                  strokeLinecap="round"
                />
              ) : null}
            </Svg>
          </View>
        </View>
      ) : (
        <View style={{ height: alto }} />
      )}
      {media > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 3 }}>
            {[0, 1, 2].map((k) => (
              <View
                key={k}
                style={{ width: 5, height: 2, borderRadius: 1, backgroundColor: t.c.aviso }}
              />
            ))}
          </View>
          <Texto rol="nota" tono="suave">
            {`Promedio: ${formato(media.toFixed(2))} ${periodo === 'día' ? 'por día' : 'al mes'}`}
          </Texto>
        </View>
      ) : null}
    </View>
  );
}

const capital = (x: string) => x.replace(/^./, (c) => c.toUpperCase());

/** Curva que no se pasa de sus puntos: el saldo dibujado nunca es mayor que el de verdad. */
function monotona(pts: readonly (readonly [number, number])[]): string {
  const n = pts.length;
  const f = (x: number) => x.toFixed(1);
  if (n === 0) return '';
  if (n === 1) return `M${f(pts[0]![0])} ${f(pts[0]![1])}`;
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1]![0] - pts[i]![0]);
    m.push((pts[i + 1]![1] - pts[i]![1]) / (dx[i]! || 1));
  }
  const tg = [m[0]!];
  for (let i = 1; i < n - 1; i++) {
    const a = m[i - 1]!;
    const b = m[i]!;
    tg.push(
      a * b <= 0
        ? 0
        : (3 * (dx[i - 1]! + dx[i]!)) /
            ((2 * dx[i]! + dx[i - 1]!) / a + (dx[i]! + 2 * dx[i - 1]!) / b),
    );
  }
  tg.push(m[n - 2]!);
  let d = `M${f(pts[0]![0])} ${f(pts[0]![1])}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i]! / 3;
    d += `C${f(pts[i]![0] + h)} ${f(pts[i]![1] + tg[i]! * h)} ${f(pts[i + 1]![0] - h)} ${f(pts[i + 1]![1] - tg[i + 1]! * h)} ${f(pts[i + 1]![0])} ${f(pts[i + 1]![1])}`;
  }
  return d;
}

/** Línea con área (patrimonio, saldo proyectado). Se recorre con el dedo. */
export function GraficoLinea({
  puntos,
  etiquetas,
  largas,
  resumen,
  formato = compacto,
  alto = 200,
  color,
  cero,
  marcas,
  nombre = 'Saldo',
  subirEsMalo,
  comparar = 'inicio',
}: {
  puntos: TextoMonto[];
  etiquetas?: string[];
  largas?: string[];
  resumen: string;
  formato?: (m: TextoMonto) => string;
  alto?: number;
  color?: string;
  cero?: boolean;
  marcas?: { indice: number; etiqueta: string }[];
  /** Qué es la línea: "Patrimonio", "Saldo". */
  nombre?: string;
  /** Es una deuda: que suba no es buena noticia. */
  subirEsMalo?: boolean;
  /** Contra qué se compara lo señalado: el punto anterior o el primero. */
  comparar?: 'anterior' | 'inicio';
}) {
  const t = useTema();
  const id = useIdSvg();
  const [ancho, alLayout] = useAncho();
  const n = puntos.length;
  const [propio, setPropio] = useState<number | null>(null);
  const elegido = Math.min(n - 1, propio ?? n - 1);
  const entrada = useEntrada(900, `${n}`);
  const vals = useMemo(() => puntos.map(num), [puntos]);
  const arriba = 14;
  const abajo = etiquetas ? 26 : 8;
  const util = alto - abajo - arriba;
  const menor = n ? Math.min(...vals) : 0;
  const mayor = n ? Math.max(...vals) : 0;
  // Si todo está lejos de cero, el eje se acerca: si no, un año bueno parece una raya.
  const cerca = menor > 0 && mayor > 0 && (mayor - menor) / mayor < 0.6;
  const suelo = cerca ? Math.max(0, menor - (mayor - menor || mayor) * 0.35) : Math.min(0, menor);
  const cima = mayor + (mayor - suelo || 1) * 0.08;
  const izq = anchoEje([suelo, (suelo + cima) / 2, cima]);
  const paso = n > 1 ? (ancho - izq - 12) / (n - 1) : 0;
  // Cada punto manda en la mitad de camino hacia sus vecinos.
  const senal = useSenal(n, izq - paso / 2, paso * n, (i) => {
    if (i !== elegido) setPropio(i);
  });
  if (n === 0) return null;
  const x = (i: number) => (n <= 1 ? (ancho + izq) / 2 : izq + 4 + i * paso);
  const y = (v: number) => arriba + util * (1 - (v - suelo) / (cima - suelo || 1));
  const pts = vals.map((v, i) => [x(i), y(v)] as const);
  const d = monotona(pts);
  const area = `${d}L${x(n - 1).toFixed(1)} ${arriba + util}L${x(0).toFixed(1)} ${arriba + util}Z`;
  const trazo = color ?? t.c.primario;
  const cada = etiquetas
    ? Math.max(1, Math.ceil(n / Math.max(2, Math.floor((ancho - izq) / 58))))
    : 1;
  const base = comparar === 'anterior' ? Math.max(0, elegido - 1) : 0;
  const cambio = aCentavos(puntos[elegido]!) - aCentavos(puntos[base]!);
  const abs = cambio < 0n ? -cambio : cambio;
  const marca = marcas?.find((m) => m.indice === elegido);
  return (
    <View onLayout={alLayout} style={{ gap: 12 }}>
      <Lectura
        titulo={capital(largas?.[elegido] ?? etiquetas?.[elegido] ?? '')}
        nota={
          marca ? (
            <Texto rol="rotulo" tono="peligro">
              {marca.etiqueta}
            </Texto>
          ) : undefined
        }
        datos={[
          {
            etiqueta: nombre,
            valor: formato(puntos[elegido]!),
            peor: masLargo(puntos.map(formato)),
            color: trazo,
          },
          ...(elegido !== base
            ? [
                {
                  // Desde cuándo: Patrimonio dice arriba lo de este mes, y sin fecha parecen contradecirse.
                  etiqueta: `${cambio < 0n ? 'Bajó' : 'Subió'}${etiquetas?.[base] ? ` desde ${etiquetas[base]}` : ''}`,
                  valor: formato(`${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`),
                  color: cambio < 0n === !!subirEsMalo ? t.c.entrada : t.c.peligro,
                },
              ]
            : []),
        ]}
      />
      {ancho > 0 ? (
        <View
          accessibilityRole="adjustable"
          accessibilityLabel={resumen}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) =>
            setPropio(
              Math.max(
                0,
                Math.min(n - 1, elegido + (e.nativeEvent.actionName === 'increment' ? 1 : -1)),
              ),
            )
          }
          {...senal}
          style={{ height: alto }}
        >
          <View pointerEvents="none">
            <Svg width={ancho} height={alto}>
              <Defs>
                <LinearGradient id={`${id}a`} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={trazo} stopOpacity={0.36} />
                  <Stop offset="1" stopColor={trazo} stopOpacity={0.02} />
                </LinearGradient>
                <LinearGradient
                  id={`${id}t`}
                  x1={izq}
                  y1="0"
                  x2={ancho}
                  y2="0"
                  gradientUnits="userSpaceOnUse"
                >
                  <Stop offset="0" stopColor={trazo} stopOpacity={0.55} />
                  <Stop offset="1" stopColor={trazo} />
                </LinearGradient>
                <ClipPath id={`${id}r`}>
                  <Rect x={0} y={0} width={izq + (ancho - izq) * entrada} height={alto} />
                </ClipPath>
              </Defs>
              {[0, 0.5, 1].map((f) => {
                const v = suelo + (cima - suelo) * f;
                return (
                  <G key={f}>
                    <Line
                      x1={izq}
                      x2={ancho}
                      y1={y(v)}
                      y2={y(v)}
                      stroke={t.c.divisor}
                      strokeDasharray="2 5"
                    />
                    <SvgText
                      x={izq - 8}
                      y={y(v) + 4}
                      fontSize={12}
                      fill={t.c.textoTenue}
                      textAnchor="end"
                      fontFamily={t.fuente('media')}
                    >
                      {formatearCompacto(String(Math.round(v)))}
                    </SvgText>
                  </G>
                );
              })}
              {cero && suelo < 0 ? (
                <Line
                  x1={izq}
                  x2={ancho}
                  y1={y(0)}
                  y2={y(0)}
                  stroke={t.c.peligro}
                  strokeDasharray="5 4"
                  strokeWidth={1.4}
                />
              ) : null}
              <G clipPath={`url(#${id}r)`}>
                <Path d={area} fill={`url(#${id}a)`} />
                <Path
                  d={d}
                  stroke={`url(#${id}t)`}
                  strokeWidth={3}
                  fill="none"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {n <= 14
                  ? pts.map(([a, b], i) => (
                      <Circle
                        key={i}
                        cx={a}
                        cy={b}
                        r={3}
                        fill={t.c.superficie}
                        stroke={trazo}
                        strokeWidth={1.8}
                      />
                    ))
                  : null}
              </G>
              {marcas?.map((m) => (
                <Circle
                  key={m.indice}
                  cx={x(m.indice)}
                  cy={y(vals[m.indice] ?? 0)}
                  r={5}
                  fill={t.c.superficie}
                  stroke={t.c.peligro}
                  strokeWidth={2.4}
                />
              ))}
              {entrada >= 1 ? (
                <>
                  <Line
                    x1={x(elegido)}
                    x2={x(elegido)}
                    y1={y(vals[elegido]!)}
                    y2={arriba + util}
                    stroke={trazo}
                    strokeWidth={1.4}
                    strokeDasharray="3 4"
                  />
                  <Circle
                    cx={x(elegido)}
                    cy={y(vals[elegido]!)}
                    r={11}
                    fill={trazo}
                    fillOpacity={0.2}
                  />
                  <Circle
                    cx={x(elegido)}
                    cy={y(vals[elegido]!)}
                    r={5.5}
                    fill={trazo}
                    stroke={t.c.superficie}
                    strokeWidth={2.4}
                  />
                </>
              ) : null}
              {etiquetas?.map((e, i) => {
                const activo = i === elegido;
                const lejos = Math.abs(i - elegido) >= cada || activo;
                return activo || (i % cada === 0 && lejos) ? (
                  <SvgText
                    key={e + i}
                    x={Math.min(Math.max(x(i), izq + 10), ancho - 18)}
                    y={alto - 6}
                    fontSize={13}
                    fill={activo ? t.c.primario : t.c.textoTenue}
                    textAnchor="middle"
                    fontFamily={t.fuente(activo ? 'negrita' : 'media')}
                  >
                    {e}
                  </SvgText>
                ) : null;
              })}
            </Svg>
          </View>
        </View>
      ) : (
        <View style={{ height: alto }} />
      )}
    </View>
  );
}

/**
 * El color de cada categoría en un gráfico: el de su familia. Si dos comparten familia, la segunda
 * toma otro libre. La rosca y las barras lo piden igual, así un color es la misma cosa en los dos.
 */
function coloresDe(
  t: Tema,
  filas: readonly { clave: string; categoria?: string }[],
): Map<string, string> {
  const usados = new Set<string>();
  const libres = [...t.c.series, ...Object.values(t.c.tintes).map((x) => x[1])];
  return new Map(
    filas.map((f) => {
      const tinte = f.categoria ? tinteDe(f.categoria) : undefined;
      const suyo = tinte ? t.c.tintes[tinte][1] : t.c.textoTenue;
      const color = usados.has(suyo) ? (libres.find((x) => !usados.has(x)) ?? suyo) : suyo;
      usados.add(color);
      return [f.clave, color];
    }),
  );
}

/** Barras horizontales con nombre y monto: la forma más clara de comparar categorías. */
export function BarrasHorizontales({
  filas,
  formato,
  maximo,
  alElegir,
}: {
  /** `categoria` es el icono de la categoría: la barra toma su color, igual en toda la app. */
  filas: {
    clave: string;
    nombre: string;
    valor: TextoMonto;
    categoria?: string;
    nota?: string;
    /** Contra el periodo anterior: sube, baja o nada que decir. `lectura` es para oírlo. */
    cambio?: { sube: boolean; texto: string; lectura?: string };
  }[];
  formato: (m: TextoMonto) => string;
  maximo?: number;
  /** Abre lo que hay detrás de la barra (los movimientos de esa categoría). */
  alElegir?: (clave: string) => void;
}) {
  const t = useTema();
  const entrada = useEntrada(700, filas.length);
  const max = Math.max(1, ...filas.map((f) => num(f.valor)));
  const total = filas.reduce((s, f) => s + num(f.valor), 0) || 1;
  const visibles = maximo ? filas.slice(0, maximo) : filas;
  const colores = coloresDe(t, filas);
  const hayCambios = visibles.some((f) => f.cambio || f.nota);
  return (
    <View style={{ gap: 2 }}>
      {visibles.map((f, i) => {
        const color = f.categoria ? colores.get(f.clave)! : t.c.series[i % 6]!;
        const pct = Math.round((num(f.valor) / total) * 100);
        const dentro = (
          <>
            {f.categoria ? <FichaIcono nombre={f.categoria} tamano={38} /> : null}
            <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Texto rol="etiqueta" lineas={t.escalaLetra > 1 ? 2 : 1}>
                    {f.nombre}
                  </Texto>
                </View>
                <Texto rol="cifra">{formato(f.valor)}</Texto>
              </View>
              {/* La barra, su porcentaje y el cambio, en una sola línea: así la lista ocupa poco. */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View
                  style={{
                    flex: 1,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: t.c.superficieAlt,
                    boxShadow: t.sombra.hundida,
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={{
                      width: `${(num(f.valor) / max) * 100 * entrada}%`,
                      minWidth: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: color,
                      backgroundImage:
                        'linear-gradient(90deg, rgba(255,255,255,0) 40%, rgba(255,255,255,0.34) 100%)',
                    }}
                  />
                </View>
                <View style={{ minWidth: 38 * t.escalaLetra, alignItems: 'flex-end' }}>
                  <Texto rol="nota" tono="tenue" lineas={1}>
                    {pct < 1 ? '< 1 %' : `${pct} %`}
                  </Texto>
                </View>
                {hayCambios ? (
                  <View
                    style={{
                      width: 62 * t.escalaLetra,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      gap: 3,
                    }}
                  >
                    {f.cambio ? (
                      <Icono
                        nombre={f.cambio.sube ? 'trend-up' : 'trend-down'}
                        tamano={15}
                        color={f.cambio.sube ? t.c.aviso : t.c.entrada}
                      />
                    ) : null}
                    <Texto
                      rol="nota"
                      tono={!f.cambio ? 'tenue' : f.cambio.sube ? 'aviso' : 'entrada'}
                      lineas={1}
                    >
                      {f.cambio?.texto ?? f.nota ?? ''}
                    </Texto>
                  </View>
                ) : null}
              </View>
            </View>
          </>
        );
        const caja = {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingVertical: 8,
        } as const;
        const etiqueta = [
          `${f.nombre}: ${formato(f.valor)}, ${pct < 1 ? 'menos de 1' : pct} %`,
          f.cambio?.lectura ?? f.cambio?.texto ?? f.nota,
        ]
          .filter(Boolean)
          .join(', ');
        return alElegir ? (
          <Pressable
            key={f.clave}
            accessibilityRole="button"
            accessibilityLabel={`${etiqueta}. Ver movimientos`}
            onPress={() => {
              hapticos.toque();
              alElegir(f.clave);
            }}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              caja,
              {
                marginHorizontal: -10,
                paddingHorizontal: 10,
                borderRadius: t.radio.md,
                backgroundColor: pressed || hovered ? t.c.superficieAlt : 'transparent',
              },
            ]}
          >
            {dentro}
          </Pressable>
        ) : (
          <View key={f.clave} style={caja} accessibilityLabel={etiqueta}>
            {dentro}
          </View>
        );
      })}
    </View>
  );
}

/** Un trozo de rosca entre dos ángulos (en vueltas, 0 arriba). */
function trozo(cx: number, cy: number, r: number, w: number, de: number, a: number): string {
  const q = (radio: number, v: number) => {
    const g = v * 2 * Math.PI - Math.PI / 2;
    return `${(cx + radio * Math.cos(g)).toFixed(2)} ${(cy + radio * Math.sin(g)).toFixed(2)}`;
  };
  const e = r + w / 2;
  const i = r - w / 2;
  const largo = a - de > 0.5 ? 1 : 0;
  return `M${q(e, de)}A${e} ${e} 0 ${largo} 1 ${q(e, a)}L${q(i, a)}A${i} ${i} 0 ${largo} 0 ${q(i, de)}Z`;
}

/**
 * La rosca: qué parte del total se lleva cada cosa. Toca un trozo y en el centro se lee cuál es.
 * Más de seis no se distinguen: los pequeños se juntan en "Lo demás".
 */
export function Rosca({
  filas,
  formato,
  titulo,
  resumen,
  tamano = 208,
  elegida,
  alElegir,
}: {
  filas: { clave: string; nombre: string; valor: TextoMonto; categoria?: string }[];
  formato: (m: TextoMonto) => string;
  /** Lo que dice el centro cuando no hay nada elegido: "Gastaste". */
  titulo: string;
  resumen: string;
  tamano?: number;
  elegida?: string | null;
  alElegir?: (clave: string | null) => void;
}) {
  const t = useTema();
  const [propia, setPropia] = useState<string | null>(null);
  const activa = elegida === undefined ? propia : elegida;
  const entrada = useEntrada(900, filas.length);
  const total = filas.reduce((s, f) => s + num(f.valor), 0);
  const partes = useMemo(() => {
    const colores = coloresDe(t, filas);
    const grandes = filas.length > 6 ? filas.slice(0, 5) : filas;
    const resto = filas.slice(grandes.length).reduce((s, f) => s + num(f.valor), 0);
    const lista = grandes.map((f) => ({ ...f, n: num(f.valor), color: colores.get(f.clave)! }));
    if (resto > 0)
      lista.push({
        clave: 'resto',
        nombre: 'Lo demás',
        valor: resto.toFixed(2),
        categoria: undefined,
        n: resto,
        color: t.c.bordeFuerte,
      });
    return lista.map((x, k) => {
      const antes = lista.slice(0, k).reduce((a, y) => a + y.n, 0);
      return { ...x, desde: antes / (total || 1), hasta: (antes + x.n) / (total || 1) };
    });
  }, [filas, total, t]);
  if (total <= 0) return null;
  const c = tamano / 2;
  const w = tamano * 0.13;
  const r = c - w / 2 - 6;
  const foco = partes.find((x) => x.clave === activa);
  const entera = formato(foco ? foco.valor : total.toFixed(2));
  const cifra = entera.length > 13 ? acortarMonto(entera) : entera;
  const elegir = (clave: string) => {
    hapticos.toque();
    const nueva = clave === activa ? null : clave;
    setPropia(nueva);
    alElegir?.(nueva);
  };
  return (
    <View
      accessibilityLabel={resumen}
      style={{ width: tamano, height: tamano, alignSelf: 'center' }}
    >
      <Svg width={tamano} height={tamano}>
        <Circle cx={c} cy={c} r={r} stroke={t.c.superficieAlt} strokeWidth={w} fill="none" />
        {partes.map((x) => {
          const aire = partes.length > 1 ? 0.0035 : 0;
          const de = (x.desde + aire) * entrada;
          const a = Math.min((x.hasta - aire) * entrada, 0.9999);
          if (a <= de) return null;
          const on = x.clave === activa;
          return (
            <Path
              key={x.clave}
              d={trozo(c, c, r, on ? w + 8 : w, de, a)}
              fill={x.color}
              fillOpacity={activa && !on ? 0.38 : 1}
              onPress={() => elegir(x.clave)}
            />
          );
        })}
      </Svg>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          inset: 0,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: w + 12,
          gap: 1,
        }}
      >
        <Texto rol="nota" tono="suave" lineas={1}>
          {foco ? foco.nombre : titulo}
        </Texto>
        <Texto
          rol="subtitulo"
          lineas={1}
          estilo={{
            // Con letra grande, hasta donde deja el hueco.
            fontSize: Math.min(
              (t.texto('subtitulo').fontSize ?? 20) * Math.min(1, 12 / cifra.length),
              (tamano - 2 * (w + 12)) / (cifra.length * 0.58),
            ),
          }}
        >
          {cifra}
        </Texto>
        {foco ? (
          <Texto rol="rotulo" tono="tenue">
            {`${Math.round((foco.n / total) * 100)} %`}
          </Texto>
        ) : null}
      </View>
    </View>
  );
}

/** Un puntaje en media vuelta, con su aguja: la salud financiera. */
export function Medidor({
  valor,
  maximo = 100,
  color,
  pista,
  tamano = 220,
  children,
  etiqueta,
}: {
  valor: number;
  maximo?: number;
  color: string;
  pista: string;
  tamano?: number;
  children?: ReactNode;
  etiqueta: string;
}) {
  const id = useIdSvg();
  const entrada = useEntrada(1100, valor);
  const k = Math.max(0, Math.min(1, valor / maximo)) * entrada;
  const c = tamano / 2;
  const w = tamano * 0.085;
  const r = c - w;
  const desde = -0.34;
  const vuelta = 0.68;
  const marcas = 20;
  const punto = (v: number, radio: number) => {
    const g = v * 2 * Math.PI - Math.PI / 2;
    return [c + radio * Math.cos(g), c + radio * Math.sin(g)] as const;
  };
  const [px, py] = punto(desde + vuelta * k, r);
  const arcoDe = (de: number, a: number) => {
    const [x0, y0] = punto(de, r);
    const [x1, y1] = punto(a, r);
    return `M${x0} ${y0}A${r} ${r} 0 ${a - de > 0.5 ? 1 : 0} 1 ${x1} ${y1}`;
  };
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={etiqueta}
      accessibilityValue={{ min: 0, max: maximo, now: valor }}
      style={{ width: tamano, height: tamano * 0.8, alignSelf: 'center' }}
    >
      <Svg width={tamano} height={tamano * 0.8}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={color} stopOpacity={0.45} />
            <Stop offset="1" stopColor={color} />
          </LinearGradient>
        </Defs>
        <Path
          d={arcoDe(desde, desde + vuelta)}
          stroke={pista}
          strokeWidth={w}
          fill="none"
          strokeLinecap="round"
        />
        {Array.from({ length: marcas + 1 }, (_, i) => {
          const v = desde + (vuelta * i) / marcas;
          const [a, b] = punto(v, r - w * 0.95);
          const [e, f] = punto(v, r - w * (i % 5 === 0 ? 1.5 : 1.22));
          return (
            <Line
              key={i}
              x1={a}
              y1={b}
              x2={e}
              y2={f}
              stroke={i / marcas <= k ? color : pista}
              strokeWidth={i % 5 === 0 ? 2.2 : 1.4}
              strokeLinecap="round"
            />
          );
        })}
        {k > 0.004 ? (
          <Path
            d={arcoDe(desde, desde + vuelta * k)}
            stroke={`url(#${id})`}
            strokeWidth={w}
            fill="none"
            strokeLinecap="round"
          />
        ) : null}
        <Circle cx={px} cy={py} r={w * 0.72} fill="#FFFFFF" />
        <Circle cx={px} cy={py} r={w * 0.4} fill={color} />
      </Svg>
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: tamano * 0.24,
          alignItems: 'center',
          gap: 0,
        }}
      >
        {children}
      </View>
    </View>
  );
}

/**
 * El mes en cuadros, un cuadro por día: más oscuro, más se gastó. Enseña de un vistazo en qué días
 * se va el dinero. Toca un día para leerlo.
 */
export function MapaDeDias({
  dias,
  formato,
  alElegir,
}: {
  /** En orden, desde el día 1. `fecha` es AAAA-MM-DD; `futuro`, un día que no ha llegado. */
  dias: { fecha: string; valor: TextoMonto; futuro?: boolean; hoy?: boolean }[];
  formato: (m: TextoMonto) => string;
  alElegir?: (fecha: string) => void;
}) {
  const t = useTema();
  const [ancho, alLayout] = useAncho();
  const [propio, setPropio] = useState<string | null>(null);
  const primero = dias[0];
  if (!primero) return null;
  const [a, m, d] = primero.fecha.split('-').map(Number);
  // La semana empieza el lunes.
  const hueco = (new Date(Date.UTC(a!, m! - 1, d!)).getUTCDay() + 6) % 7;
  const vals = dias.map((x) => num(x.valor));
  const max = Math.max(1, ...vals);
  const hoy = dias.find((x) => x.hoy);
  const mayor = dias[vals.indexOf(Math.max(...vals))]!;
  const foco =
    dias.find((x) => x.fecha === propio) ?? (num(mayor.valor) > 0 ? mayor : (hoy ?? primero));
  const aire = 5;
  const lado = Math.min(46, (ancho - aire * 6) / 7);
  const nombreDia = (f: string) =>
    new Intl.DateTimeFormat('es', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    }).format(new Date(`${f}T00:00:00Z`));
  const fuerza = (v: number) => (v <= 0 ? 0 : 0.22 + 0.78 * Math.sqrt(v / max));
  return (
    <View onLayout={alLayout} style={{ gap: 12 }}>
      <Lectura
        titulo={capital(nombreDia(foco.fecha))}
        nota={
          foco === mayor && num(mayor.valor) > 0 ? (
            <Texto rol="rotulo" tono="aviso">
              El día más alto
            </Texto>
          ) : undefined
        }
        datos={[{ etiqueta: 'Gastaste', valor: formato(foco.valor), color: t.c.primario }]}
      />
      {ancho > 0 ? (
        <View style={{ gap: aire, alignSelf: 'center' }}>
          <View style={{ flexDirection: 'row', gap: aire }}>
            {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x, i) => (
              <View key={i} style={{ width: lado, alignItems: 'center' }}>
                <Texto rol="rotulo" tono="tenue">
                  {x}
                </Texto>
              </View>
            ))}
          </View>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: aire,
              width: lado * 7 + aire * 6 + 1,
            }}
          >
            {Array.from({ length: hueco }, (_, i) => (
              <View key={`h${i}`} style={{ width: lado, height: lado * 0.86 }} />
            ))}
            {dias.map((x, i) => {
              const k = fuerza(vals[i]!);
              const on = x.fecha === foco.fecha;
              return (
                <Pressable
                  key={x.fecha}
                  accessibilityRole="button"
                  accessibilityLabel={`${nombreDia(x.fecha)}: ${x.futuro ? 'aún no llega' : formato(x.valor)}`}
                  disabled={x.futuro}
                  onPress={() => {
                    hapticos.toque();
                    if (on && propio) alElegir?.(x.fecha);
                    else setPropio(x.fecha);
                  }}
                  style={{
                    width: lado,
                    height: lado * 0.86,
                    borderRadius: 10,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: x.futuro ? 'transparent' : t.c.superficieAlt,
                    borderWidth: on ? 2 : x.futuro ? 1 : 0,
                    borderStyle: x.futuro ? 'dashed' : 'solid',
                    borderColor: on ? t.c.texto : t.c.divisor,
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={{
                      position: 'absolute',
                      inset: 0,
                      backgroundColor: t.c.primario,
                      opacity: k,
                    }}
                  />
                  <Texto
                    rol="rotulo"
                    color={k > 0.55 ? t.c.sobrePrimario : x.futuro ? t.c.textoTenue : t.c.texto}
                  >
                    {String(Number(x.fecha.slice(8)))}
                  </Texto>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}
