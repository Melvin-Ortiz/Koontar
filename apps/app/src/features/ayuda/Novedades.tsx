// Novedades: lo nuevo se prueba, no se lee. Arriba, fichas que se deslizan con un botón a cada
// cosa; abajo, la historia en una línea por versión, que se abre si interesa.
import { fechas } from '@koontar/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import versiones from '@/lib/versiones.json';
import { useEspacio } from '@/lib/espacio';
import { BotonIcono, Boton, Enlace, Tarjeta, Texto } from '@/ui/componentes';
import { hapticos } from '@/ui/hapticos';
import { Icono, tinteDe } from '@/ui/iconos';
import { Aparece, Flota } from '@/ui/movimiento';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import { cambiarGuia, useGuia } from './estado';

type Destacado = { icono: string; titulo: string; texto: string; accion: string; ruta: string };
type Version = {
  id: string;
  titulo: string;
  fecha: string;
  cambios: string[];
  destacados?: Destacado[];
};
const LISTA = versiones as Version[];
export const INSTALADA = LISTA[0]!.id;

export function Novedades() {
  const t = useTema();
  const [todas, setTodas] = useState(false);
  const actual = LISTA[0]!;
  const viejas = todas ? LISTA.slice(1) : LISTA.slice(1, 5);
  return (
    <View style={{ gap: t.esp.lg }}>
      <View style={{ gap: 2 }}>
        <Texto rol="subtitulo" rolAccesible="header">
          {actual.titulo}
        </Texto>
        <Texto rol="nota" tono="tenue">
          {`Koontar ${actual.id}, lo nuevo`}
        </Texto>
      </View>
      {actual.destacados ? <Carrusel fichas={actual.destacados} /> : null}
      <Texto rol="cuerpoFuerte" rolAccesible="header">
        Antes de eso
      </Texto>
      <View>
        {viejas.map((x, k) => (
          <Hito key={x.id} x={x} ultimo={k === viejas.length - 1} />
        ))}
      </View>
      {!todas && LISTA.length > 5 ? (
        <Enlace etiqueta="Ver toda la historia" alPresionar={() => setTodas(true)} />
      ) : null}
    </View>
  );
}

function Carrusel({ fichas }: { fichas: Destacado[] }) {
  const t = useTema();
  const v = useVentana();
  const ancho = 254;
  const hijos = fichas.map((f, k) => <Ficha key={f.titulo} f={f} k={k} ancho={ancho} />);
  if (v.amplia)
    return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.md }}>{hijos}</View>;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={ancho + t.esp.md}
      decelerationRate="fast"
      style={{ marginHorizontal: -t.esp.lg, flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: t.esp.lg, paddingVertical: 6, gap: t.esp.md }}
    >
      {hijos}
    </ScrollView>
  );
}

function Ficha({ f, k, ancho }: { f: Destacado; k: number; ancho: number }) {
  const t = useTema();
  const v = useVentana();
  const tinte = tinteDe(f.icono);
  const [fondo, color] = tinte ? t.c.tintes[tinte] : [t.c.primarioSuave, t.c.primario];
  return (
    <Aparece
      retraso={k * 90}
      sube={14}
      estilo={{
        width: v.amplia ? undefined : ancho,
        flexGrow: v.amplia ? 1 : 0,
        flexBasis: v.amplia ? 240 : undefined,
        borderRadius: t.radio.xl,
        backgroundColor: t.c.superficie,
        boxShadow: t.sombra.tarjeta,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          height: 122,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: fondo,
        }}
      >
        <View
          style={{
            position: 'absolute',
            width: 170,
            height: 170,
            borderRadius: 85,
            borderWidth: 22,
            borderColor: color,
            opacity: 0.09,
            right: -40,
            top: -60,
          }}
        />
        <Flota retraso={k * 700}>
          <Icono nombre={f.icono} tamano={72} color={color!} />
        </Flota>
      </View>
      <View style={{ padding: t.esp.lg, gap: 6, flex: 1 }}>
        <Texto rol="cuerpoFuerte" lineas={1}>
          {f.titulo}
        </Texto>
        <Texto rol="etiqueta" tono="suave" lineas={2} estilo={{ minHeight: 42 }}>
          {f.texto}
        </Texto>
        <View style={{ alignItems: 'flex-start', marginTop: 4 }}>
          <Boton
            etiqueta={f.accion}
            tamano="sm"
            variante="secundario"
            alPresionar={() => router.push(f.ruta as never)}
          />
        </View>
      </View>
    </Aparece>
  );
}

/** Una versión en la línea del tiempo: su nombre y, si se toca, lo que trajo. */
function Hito({ x, ultimo }: { x: Version; ultimo: boolean }) {
  const t = useTema();
  const [abierta, setAbierta] = useState(false);
  return (
    <View style={{ flexDirection: 'row', gap: t.esp.md }}>
      <View style={{ width: 16, alignItems: 'center' }}>
        <View
          style={{
            width: 14,
            height: 14,
            marginTop: 17,
            borderRadius: 7,
            borderWidth: 3,
            borderColor: t.c.primario,
            backgroundColor: abierta ? t.c.primario : t.c.fondo,
          }}
        />
        {ultimo ? null : (
          <View
            style={{
              flex: 1,
              width: 2,
              marginTop: 4,
              marginBottom: -13,
              backgroundColor: t.c.borde,
            }}
          />
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: abierta }}
        onPress={() => {
          hapticos.toque();
          setAbierta(!abierta);
        }}
        style={{ flex: 1, minHeight: 48, paddingVertical: 11, gap: 6 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Texto rol={abierta ? 'cuerpoFuerte' : 'cuerpo'} lineas={2}>
              {x.titulo}
            </Texto>
          </View>
          <Texto rol="nota" tono="tenue">
            {x.id}
          </Texto>
        </View>
        {abierta ? (
          <Aparece sube={4} estilo={{ gap: 4 }}>
            {x.cambios.map((c) => (
              <Texto key={c} rol="etiqueta" tono="suave">
                {c}
              </Texto>
            ))}
            <Texto rol="nota" tono="tenue">
              {`${fechas.partes(x.fecha).dia} de ${fechas.nombreMes(x.fecha).replace(' ', ' de ')}`}
            </Texto>
          </Aparece>
        ) : null}
      </Pressable>
    </View>
  );
}

/** En Inicio, una sola vez por versión: hay algo nuevo y se puede ver o quitar. */
export function AvisoNovedades() {
  const t = useTema();
  const { espacio } = useEspacio();
  const guia = useGuia(espacio.id);
  const actual = LISTA[0]!;
  if (!actual.destacados || guia.novedades === actual.id) return null;
  const visto = () => cambiarGuia(espacio.id, { novedades: actual.id });
  return (
    <Tarjeta
      alPresionar={() => {
        visto();
        router.push('/ajustes/acerca');
      }}
      etiqueta="Ver las novedades"
      estilo={{ paddingVertical: 10, paddingRight: 6 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
        <Flota alto={3}>
          <Icono nombre="rocket" tamano={34} color={t.c.primario} />
        </Flota>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto rol="cuerpoFuerte" lineas={1}>
            {`${actual.destacados.length} cosas nuevas`}
          </Texto>
          <Texto rol="nota" tono="suave" lineas={1}>
            {`${actual.destacados[0]!.titulo} y más`}
          </Texto>
        </View>
        <BotonIcono icono="x" tono="suave" etiqueta="Quitar el aviso" alPresionar={visto} />
      </View>
    </Tarjeta>
  );
}
