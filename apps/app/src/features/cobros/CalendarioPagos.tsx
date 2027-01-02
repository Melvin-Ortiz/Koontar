// El mes en cuadros con lo que entra y lo que sale cada día. Toca un día y abajo se lee qué toca.
import { fechas, type Fecha, type TextoMonto } from '@koontar/core';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { useFormato } from '@/features/analisis/formato';
import { moverPeriodo, periodoDe } from '@/features/plan/logica';
import { NavegadorMes } from '@/features/plan/ui';
import { useEspacio } from '@/lib/espacio';
import { Seccion, Tarjeta, Texto } from '@/ui/componentes';
import { hapticos } from '@/ui/hapticos';
import { useTema } from '@/ui/tema';

import { pagosDelMes, sumaDe, type PagoRepetido } from './calendario';

const DIAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
/** De hoy hasta dentro de un año: más allá, los montos ya no son estos. */
const MESES = 12;
const AIRE = 4;

export function CalendarioPagos({
  pagos,
  titulo = 'Tu calendario',
  alAbrir,
}: {
  pagos: readonly PagoRepetido[];
  titulo?: string;
  alAbrir?: (id: string) => void;
}) {
  const t = useTema();
  const { hoy, moneda } = useEspacio();
  const { formato } = useFormato(moneda);
  const actual = periodoDe(hoy);
  // A fin de mes ya no queda nada en este: se abre en el que tiene algo.
  const [periodo, setPeriodo] = useState(() =>
    pagosDelMes(pagos, `${actual}-01`).some((p) => p.fecha >= hoy)
      ? actual
      : moverPeriodo(actual, 1),
  );
  const [elegido, setElegido] = useState<Fecha | null>(null);
  const mes = `${periodo}-01`;
  const del = pagosDelMes(pagos, mes);
  const porDia = new Map<Fecha, typeof del>();
  for (const p of del) porDia.set(p.fecha, [...(porDia.get(p.fecha) ?? []), p]);
  const { anio, mes: m } = fechas.partes(mes);
  const hueco = (new Date(Date.UTC(anio, m - 1, 1)).getUTCDay() + 6) % 7;
  const dias = fechas.diasDelMes(anio, m);
  const celdas = Array.from({ length: Math.ceil((hueco + dias) / 7) * 7 }, (_, k) => {
    const d = k - hueco + 1;
    return d >= 1 && d <= dias ? fechas.crear(anio, m, d) : null;
  });
  const foco = elegido ?? del.find((p) => p.fecha >= hoy)?.fecha ?? del[0]?.fecha ?? null;
  const suyos = foco ? (porDia.get(foco) ?? []) : [];
  const sale = sumaDe(del, false);
  const entra = sumaDe(del, true);
  const ir = (d: number) => {
    setPeriodo((p) => moverPeriodo(p, d));
    setElegido(null);
  };
  const neto = (x: typeof del): { texto: TextoMonto; entra: boolean } | null => {
    const e = Number(sumaDe(x, true));
    const s = Number(sumaDe(x, false));
    return e || s ? { texto: Math.abs(e - s).toFixed(2), entra: e > s } : null;
  };
  return (
    <Seccion titulo={titulo} sinCaja>
      <Tarjeta estilo={{ gap: t.esp.md }}>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: t.esp.sm,
          }}
        >
          <View style={{ marginLeft: -t.esp.sm }}>
            <NavegadorMes
              periodo={periodo}
              alCambiar={ir}
              minimo={actual}
              maximo={moverPeriodo(actual, MESES)}
            />
          </View>
          <Texto rol="nota" tono="suave">
            {[`Salen ${formato(sale)}`, Number(entra) > 0 ? `entran ${formato(entra)}` : null]
              .filter(Boolean)
              .join(', ')}
          </Texto>
        </View>
        <View style={{ gap: AIRE }}>
          <View style={{ flexDirection: 'row', gap: AIRE }} aria-hidden>
            {DIAS.map((d, k) => (
              <View key={k} style={{ flex: 1, alignItems: 'center' }}>
                <Texto rol="rotulo" tono="tenue">
                  {d}
                </Texto>
              </View>
            ))}
          </View>
          {Array.from({ length: celdas.length / 7 }, (_, s) => (
            <View key={s} style={{ flexDirection: 'row', gap: AIRE }}>
              {celdas.slice(s * 7, s * 7 + 7).map((f, k) => {
                const de = f ? (porDia.get(f) ?? []) : [];
                if (!f) return <View key={k} style={{ flex: 1 }} />;
                const on = f === foco;
                const esHoy = f === hoy;
                const n = neto(de);
                const color = de.some((x) => !x.entra) ? t.c.primario : t.c.exito;
                return (
                  <Pressable
                    key={k}
                    accessibilityRole={de.length ? 'button' : undefined}
                    accessibilityLabel={`${fechas.larga(f)}${de.length ? `: ${de.map((x) => x.nombre).join(', ')}` : ', nada'}`}
                    aria-selected={de.length ? on : undefined}
                    disabled={de.length === 0}
                    {...(Platform.OS === 'web' && de.length === 0
                      ? { tabIndex: -1 as const }
                      : null)}
                    onPress={() => {
                      hapticos.toque();
                      setElegido(f);
                    }}
                    style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({
                      flex: 1,
                      minWidth: 0,
                      height: 46,
                      borderRadius: 10,
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 3,
                      backgroundColor: on
                        ? t.c.primarioSuave
                        : hovered || de.length
                          ? t.c.superficieAlt
                          : 'transparent',
                      borderWidth: on || esHoy ? 2 : 0,
                      borderColor: on ? t.c.primario : t.c.bordeFuerte,
                    })}
                  >
                    <Texto rol="rotulo" tono={de.length ? 'normal' : f < hoy ? 'tenue' : 'suave'}>
                      {String(Number(f.slice(8)))}
                    </Texto>
                    {n ? (
                      <View
                        style={{ width: 18, height: 4, borderRadius: 2, backgroundColor: color }}
                      />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
        <View accessibilityLiveRegion="polite" style={{ gap: t.esp.xs, minHeight: 52 }}>
          {foco ? (
            <>
              <Texto rol="nota" tono="suave">
                {fechas.larga(foco).replace(/^./, (c) => c.toUpperCase())}
              </Texto>
              {suyos.map((p, k) => (
                <Pressable
                  key={`${p.id}${k}`}
                  accessibilityRole={alAbrir ? 'button' : undefined}
                  disabled={!alAbrir}
                  onPress={() => alAbrir?.(p.id)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: t.esp.md,
                    minHeight: 32,
                  }}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Texto rol="cuerpo" lineas={1}>
                      {p.nombre}
                    </Texto>
                  </View>
                  <Texto rol="cifra" tono={p.entra ? 'exito' : 'normal'}>
                    {p.monto ? `${p.entra ? '+' : '-'}${formato(p.monto)}` : 'Falta la tasa'}
                  </Texto>
                </Pressable>
              ))}
            </>
          ) : (
            <Texto rol="apoyo" tono="suave">
              Este mes no toca nada.
            </Texto>
          )}
        </View>
      </Tarjeta>
    </Seccion>
  );
}
