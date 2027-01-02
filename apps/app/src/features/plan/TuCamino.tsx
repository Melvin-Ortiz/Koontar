// "Tu camino": lo que ya juntaste y lo que viene, y cuánto cambia la fecha si apartas más o menos.
// Mover el monto no guarda nada; el botón pone la fecha nueva en la meta.
import { fechas, type Fecha, type TextoMonto } from '@koontar/core';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { useEspacio } from '@/lib/espacio';
import { Boton, Insignia, Seccion, Tarjeta, Texto } from '@/ui/componentes';
import { Deslizador } from '@/ui/deslizador';
import { textoMonto } from '@/ui/dinero';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import { caminoMeta, mesesQueFaltan, rangoAporte, type PuntoCamino } from './camino';

const ALTO = 120;
/** Con 50 años o más por delante no hay fecha que valga. */
const textoMesesFaltan = (n: number) =>
  n < 24
    ? `${n} ${n === 1 ? 'mes' : 'meses'}`
    : `${Math.floor(n / 12)} años${n % 12 ? ` y ${n % 12} ${n % 12 === 1 ? 'mes' : 'meses'}` : ''}`;

export function TuCamino({
  aportes,
  apartado,
  objetivo,
  falta,
  partida,
  alMes,
  alMover,
  fecha,
  alPonerFecha,
}: {
  aportes: readonly { fecha: Fecha; monto: TextoMonto }[];
  apartado: TextoMonto;
  objetivo: TextoMonto;
  falta: TextoMonto;
  /** Lo que pide la fecha de ahora (o una sugerencia, si no tiene). */
  partida: TextoMonto;
  /** Lo elegido con el deslizador. */
  alMes: TextoMonto;
  alMover: (m: TextoMonto) => void;
  /** La fecha límite de la meta. */
  fecha: Fecha | null;
  alPonerFecha?: (f: Fecha) => void;
}) {
  const t = useTema();
  const { hoy, moneda } = useEspacio();
  const v = useVentana();
  const d = (m: TextoMonto) => textoMonto(m, moneda, { decimales: false });
  const puntos = caminoMeta({
    aportes,
    apartado,
    objetivo,
    alMes,
    hoy,
    barras: v.amplia ? 16 : 13,
  });
  const faltan = mesesQueFaltan(objetivo, apartado, alMes);
  const llegas = faltan ? fechas.sumarMeses(hoy, faltan) : null;
  const igual = !!llegas && !!fecha && fechas.nombreMes(llegas) === fechas.nombreMes(fecha);
  const antes = !!llegas && !!fecha && llegas < fecha;
  const r = rangoAporte(falta, partida);
  return (
    <Seccion titulo="Tu camino" sinCaja>
      <Tarjeta estilo={{ gap: t.esp.md, justifyContent: 'space-between' }}>
        <Barras puntos={puntos} objetivo={objetivo} d={d} />
        <View style={{ gap: t.esp.xs }}>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              columnGap: t.esp.sm,
            }}
          >
            <Texto rol="apoyo" tono="suave">
              Si apartas cada mes
            </Texto>
            <Texto rol="cifraGrande">{d(alMes)}</Texto>
          </View>
          <Deslizador
            etiqueta="Cuánto apartar cada mes"
            lectura={`${d(alMes)} al mes`}
            valor={Number(alMes)}
            min={r.min}
            max={r.max}
            paso={r.paso}
            alCambiar={(x) => alMover(x.toFixed(2))}
          />
          <View
            accessibilityLiveRegion="polite"
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: t.esp.sm,
              minHeight: 44,
            }}
          >
            <View style={{ flexShrink: 1, gap: 2 }}>
              <Texto rol="cuerpoFuerte">
                {llegas ? `Llegas en ${fechas.nombreMes(llegas)}` : 'Así no llegas'}
              </Texto>
              {faltan ? (
                <Texto rol="nota" tono="tenue">
                  En {textoMesesFaltan(faltan)}
                </Texto>
              ) : null}
            </View>
            {!llegas ? null : igual ? (
              <Insignia etiqueta="Tu fecha" tono="exito" />
            ) : alPonerFecha ? (
              <Boton
                etiqueta={fecha ? 'Cambiar la fecha' : 'Poner esa fecha'}
                icono="calendar"
                variante="secundario"
                tamano="sm"
                alPresionar={() => alPonerFecha(llegas)}
              />
            ) : (
              <Insignia
                etiqueta={antes ? 'Antes de tu fecha' : 'Después de tu fecha'}
                tono={antes ? 'exito' : 'aviso'}
              />
            )}
          </View>
        </View>
      </Tarjeta>
    </Seccion>
  );
}

function Barras({
  puntos,
  objetivo,
  d,
}: {
  puntos: readonly PuntoCamino[];
  objetivo: TextoMonto;
  d: (m: TextoMonto) => string;
}) {
  const t = useTema();
  const [mira, setMira] = useState<number | null>(null);
  const de = puntos.findIndex((p) => p.cuando === 'hoy');
  const i = mira !== null && mira < puntos.length ? mira : puntos.length - 1;
  const p = puntos[i]!;
  const meta = Number(objetivo) || 1;
  const nombre = (x: PuntoCamino) =>
    x.cuando === 'hoy' ? 'Hoy' : fechas.nombreMes(x.fecha).replace(/^./, (c) => c.toUpperCase());
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: t.esp.sm }}>
        <View style={{ flexShrink: 1, gap: 2 }}>
          <Texto rol="nota" tono="suave" lineas={1}>
            {nombre(p)}
          </Texto>
          <Texto rol="cifra">{d(p.monto)}</Texto>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <Texto rol="nota" tono="suave">
            {p.cuando === 'llevabas' ? 'Llevabas' : p.cuando === 'hoy' ? 'Llevas' : 'Llevarías'}
          </Texto>
          <Texto rol="cifra">{`${Math.round((Number(p.monto) / meta) * 100)} %`}</Texto>
        </View>
      </View>
      <View
        accessibilityRole="image"
        accessibilityLabel={`De ${d(puntos[de]!.monto)} hoy a ${d(puntos.at(-1)!.monto)} en ${fechas.nombreMes(puntos.at(-1)!.fecha)}.`}
        style={{ height: ALTO, flexDirection: 'row', alignItems: 'flex-end' }}
      >
        {puntos.map((x, k) => {
          const alto = Math.max(6, Math.round((Number(x.monto) / meta) * ALTO));
          return (
            <Pressable
              key={`${x.fecha}${x.cuando}`}
              accessible={false}
              {...(Platform.OS === 'web' ? { tabIndex: -1 as const, 'aria-hidden': true } : null)}
              onPress={() => setMira(k)}
              onHoverIn={() => setMira(k)}
              onHoverOut={() => setMira(null)}
              style={{ flex: 1, height: ALTO, justifyContent: 'flex-end', paddingHorizontal: 2 }}
            >
              <View
                style={{
                  height: alto,
                  borderRadius: 6,
                  backgroundColor:
                    x.cuando === 'viene'
                      ? k === puntos.length - 1
                        ? t.c.exito
                        : t.c.primario
                      : t.c.exito,
                  opacity: k === i ? 1 : x.cuando === 'viene' ? 0.38 : 0.8,
                }}
              />
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Texto rol="nota" tono="tenue">
          {de > 0 ? fechas.nombreMesCorto(puntos[0]!.fecha) : 'Hoy'}
        </Texto>
        <Texto rol="nota" tono="tenue">
          {fechas.nombreMes(puntos.at(-1)!.fecha)}
        </Texto>
      </View>
    </View>
  );
}
