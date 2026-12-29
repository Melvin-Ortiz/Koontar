// Gráficos propios con SVG: barras agrupadas, línea con área y barras horizontales.
// Cada gráfico lleva una frase que lo resume (para lector de pantalla y para quien no
// quiera leer el gráfico) y no usa el color como única pista.
import { aCentavos, formatearCompacto, type TextoMonto } from '@koontar/core';
import { useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { IconoCategoria, Texto } from './componentes';
import { tinteDe } from './iconos';
import { useTema } from './tema';

const num = (m: TextoMonto) => Number(aCentavos(m)) / 100;

function useAncho(inicial = 320): [number, (e: LayoutChangeEvent) => void] {
  const [ancho, setAncho] = useState(inicial);
  return [ancho, (e) => setAncho(Math.max(160, e.nativeEvent.layout.width))];
}

export type Serie = { nombre: string; color: string; patron?: 'solido' | 'rayado' };

/** Barras agrupadas por periodo (ingresos y gastos por mes). */
export function GraficoBarras({
  etiquetas,
  series,
  valores,
  resumen,
  alto = 200,
  alElegir,
  seleccion,
}: {
  etiquetas: string[];
  series: Serie[];
  valores: TextoMonto[][];
  resumen: string;
  alto?: number;
  alElegir?: (i: number) => void;
  seleccion?: number;
}) {
  const t = useTema();
  const [ancho, alLayout] = useAncho();
  const max = Math.max(1, ...valores.flat().map(num));
  const izq = 44;
  const abajo = 24;
  const alturaUtil = alto - abajo - 8;
  const grupo = (ancho - izq) / Math.max(etiquetas.length, 1);
  // En pantallas angostas los meses no caben juntos: se escribe uno sí y otro no.
  const cada = Math.max(1, Math.ceil(36 / grupo));
  const barra = Math.max(4, Math.min(18, (grupo * 0.7) / series.length));
  const lineas = [0, 0.5, 1];
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={resumen}
      onLayout={alLayout}
      style={{ gap: 8 }}
    >
      <Svg width={ancho} height={alto}>
        {lineas.map((f) => (
          <Line
            key={f}
            x1={izq}
            x2={ancho}
            y1={8 + alturaUtil * (1 - f)}
            y2={8 + alturaUtil * (1 - f)}
            stroke={t.c.divisor}
            strokeWidth={1}
          />
        ))}
        {lineas.slice(1).map((f) => (
          <SvgText
            key={f}
            x={izq - 6}
            y={12 + alturaUtil * (1 - f)}
            fontSize={13}
            fill={t.c.textoTenue}
            textAnchor="end"
            fontFamily={t.fuente('normal')}
          >
            {formatearCompacto(String(Math.round(max * f)))}
          </SvgText>
        ))}
        {etiquetas.map((et, i) => {
          const x0 =
            izq + grupo * i + (grupo - barra * series.length - 2 * (series.length - 1)) / 2;
          return (
            <G key={et + i}>
              {seleccion === i ? (
                <Rect
                  x={izq + grupo * i + 2}
                  y={4}
                  width={grupo - 4}
                  height={alturaUtil + 6}
                  rx={6}
                  fill={t.c.superficieAlt}
                />
              ) : null}
              {series.map((s, j) => {
                const v = num(valores[j]?.[i] ?? '0');
                const h = Math.max(v > 0 ? 2 : 0, (v / max) * alturaUtil);
                return (
                  <Rect
                    key={s.nombre}
                    x={x0 + j * (barra + 2)}
                    y={8 + alturaUtil - h}
                    width={barra}
                    height={h}
                    rx={Math.min(4, barra / 2)}
                    fill={s.color}
                    opacity={s.patron === 'rayado' ? 0.55 : 1}
                  />
                );
              })}
              {i % cada === (etiquetas.length - 1) % cada ? (
                <SvgText
                  x={izq + grupo * i + grupo / 2}
                  y={alto - 6}
                  fontSize={13}
                  fill={seleccion === i ? t.c.texto : t.c.textoTenue}
                  textAnchor="middle"
                  fontFamily={t.fuente('media')}
                >
                  {et}
                </SvgText>
              ) : null}
            </G>
          );
        })}
      </Svg>
      {alElegir ? (
        <View
          style={{
            position: 'absolute',
            left: izq,
            right: 0,
            top: 0,
            height: alto,
            flexDirection: 'row',
          }}
        >
          {etiquetas.map((et, i) => (
            <Pressable
              key={et + i}
              accessibilityRole="button"
              accessibilityLabel={`Ver ${et}`}
              onPress={() => alElegir(i)}
              style={{ flex: 1 }}
            />
          ))}
        </View>
      ) : null}
      <Leyenda series={series} />
    </View>
  );
}

/** Línea con área suave (patrimonio, flujo proyectado). `cero` dibuja la línea de cero. */
export function GraficoLinea({
  puntos,
  etiquetas,
  resumen,
  alto = 180,
  color,
  cero,
  marcas,
}: {
  puntos: TextoMonto[];
  etiquetas?: string[];
  resumen: string;
  alto?: number;
  color?: string;
  cero?: boolean;
  marcas?: { indice: number; etiqueta: string }[];
}) {
  const t = useTema();
  const [ancho, alLayout] = useAncho();
  const vals = puntos.map(num);
  const min = Math.min(0, ...vals);
  const max = Math.max(1, ...vals);
  const abajo = etiquetas ? 22 : 6;
  const util = alto - abajo - 10;
  const x = (i: number) =>
    vals.length <= 1 ? ancho / 2 : (i / (vals.length - 1)) * (ancho - 8) + 4;
  const y = (v: number) => 10 + util * (1 - (v - min) / (max - min || 1));
  const d = vals
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    .join(' ');
  const area = vals.length ? `${d} L${x(vals.length - 1)},${y(min)} L${x(0)},${y(min)} Z` : '';
  const trazo = color ?? t.c.primario;
  const cada = etiquetas ? Math.ceil(etiquetas.length / Math.max(2, Math.floor(ancho / 64))) : 1;
  return (
    <View accessibilityRole="image" accessibilityLabel={resumen} onLayout={alLayout}>
      <Svg width={ancho} height={alto}>
        {cero && min < 0 ? (
          <Line
            x1={0}
            x2={ancho}
            y1={y(0)}
            y2={y(0)}
            stroke={t.c.peligro}
            strokeDasharray="4 4"
            strokeWidth={1}
          />
        ) : null}
        <Path d={area} fill={trazo} opacity={0.1} />
        <Path
          d={d}
          stroke={trazo}
          strokeWidth={2.5}
          fill="none"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {vals.length ? (
          <Circle cx={x(vals.length - 1)} cy={y(vals[vals.length - 1] ?? 0)} r={4} fill={trazo} />
        ) : null}
        {marcas?.map((m) => (
          <Circle
            key={m.indice}
            cx={x(m.indice)}
            cy={y(vals[m.indice] ?? 0)}
            r={4}
            fill={t.c.superficie}
            stroke={t.c.peligro}
            strokeWidth={2}
          />
        ))}
        {etiquetas?.map((e, i) =>
          i % cada === 0 || i === etiquetas.length - 1 ? (
            <SvgText
              key={e + i}
              x={Math.min(Math.max(x(i), 18), ancho - 18)}
              y={alto - 4}
              fontSize={13}
              fill={t.c.textoTenue}
              textAnchor="middle"
              fontFamily={t.fuente('media')}
            >
              {e}
            </SvgText>
          ) : null,
        )}
      </Svg>
    </View>
  );
}

/** Barras horizontales con nombre y monto: la forma más clara de comparar categorías. */
export function BarrasHorizontales({
  filas,
  moneda,
  formato,
  maximo,
}: {
  /** `categoria` es el icono de la categoría: la barra toma su color, igual en toda la app. */
  filas: {
    clave: string;
    nombre: string;
    valor: TextoMonto;
    categoria?: string;
    nota?: string;
  }[];
  moneda: string;
  formato: (m: TextoMonto) => string;
  maximo?: number;
}) {
  const t = useTema();
  const max = Math.max(1, ...filas.map((f) => num(f.valor)));
  const visibles = maximo ? filas.slice(0, maximo) : filas;
  void moneda;
  const colorDe = (icono: string) => {
    const tinte = tinteDe(icono);
    return tinte ? t.c.tintes[tinte][1] : t.c.bordeFuerte;
  };
  return (
    <View style={{ gap: 14 }}>
      {visibles.map((f, i) => (
        <View
          key={f.clave}
          style={{ gap: 6 }}
          accessibilityLabel={`${f.nombre}: ${formato(f.valor)}`}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {f.categoria ? <IconoCategoria nombre={f.categoria} tamano={20} /> : null}
            <View style={{ flex: 1 }}>
              <Texto rol="etiqueta" lineas={1}>
                {f.nombre}
              </Texto>
            </View>
            <Texto rol="cifra">{formato(f.valor)}</Texto>
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: t.c.superficieAlt }}>
            <View
              style={{
                width: `${(num(f.valor) / max) * 100}%`,
                height: 6,
                borderRadius: 3,
                backgroundColor: f.categoria ? colorDe(f.categoria) : t.c.series[i % 6],
              }}
            />
          </View>
          {f.nota ? (
            <Texto rol="nota" tono="tenue">
              {f.nota}
            </Texto>
          ) : null}
        </View>
      ))}
    </View>
  );
}

export function Leyenda({ series }: { series: Serie[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
      {series.map((s) => (
        <View key={s.nombre} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 2,
              backgroundColor: s.color,
              opacity: s.patron === 'rayado' ? 0.55 : 1,
            }}
          />
          <Texto rol="nota" tono="suave">
            {s.nombre}
          </Texto>
        </View>
      ))}
    </View>
  );
}
