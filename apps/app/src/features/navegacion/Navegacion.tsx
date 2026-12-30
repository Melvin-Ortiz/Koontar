// Navegación por tamaño de ventana: barra inferior en teléfono, riel de iconos en tablet y
// barra lateral completa con buscador en escritorio.
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useEspacio } from '@/lib/espacio';
import { useAvisos, useInicio } from '@/lib/datos';
import { imagenDe } from '@/features/perfil/avatares';
import { Avatar, Boton, Texto } from '@/ui/componentes';
import { Desvanecido, FondoCinta } from '@/ui/cinta';
import { hapticos } from '@/ui/hapticos';
import { Icono } from '@/ui/iconos';
import { Marca, Simbolo } from '@/ui/marca';
import { Brinca, Onda, Tocable } from '@/ui/movimiento';
import { useTema } from '@/ui/tema';
import { useTeclado, useVentana } from '@/ui/ventana';

import { AREAS, areaDeRuta, ES_AREA } from './areas';

function useSinLeer(): number {
  const q = useAvisos();
  return (q.data ?? []).filter((a) => !a.leido_en).length;
}

/** `actual` es la ruta sin grupos: 'index', 'movimientos', 'movimiento/[id]'… */
export function Navegacion({ actual }: { actual: string }) {
  const v = useVentana();
  const area = areaDeRuta(actual);
  // Hasta 1280, los 160 puntos que ahorra el riel le hacen más falta al contenido.
  if (v.ancho >= 1280) return <BarraLateral area={area} actual={actual} />;
  if (v.amplia) return <Riel area={area} actual={actual} />;
  if (!ES_AREA.has(actual)) return null;
  return <BarraInferior area={area} />;
}

function irA(ruta: string) {
  hapticos.toque();
  router.navigate(ruta as never);
}

/** El botón de registrar: el único que lleva la cinta del logo. */
function BotonRegistrar({ lado, radio }: { lado: number; radio: number }) {
  const t = useTema();
  const inicio = useInicio();
  return (
    <Tocable
      accessibilityRole="button"
      accessibilityLabel="Registrar movimiento"
      hundir={0.9}
      onPress={() => irA('/registrar')}
      estilo={{
        width: lado,
        height: lado,
        borderRadius: radio,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: t.c.cinta[1],
        boxShadow: t.sombra.cinta,
      }}
    >
      {inicio.data && !inicio.data.tiene_movimientos ? (
        <Onda radio={radio} color={t.c.cinta[2]} />
      ) : null}
      <FondoCinta radio={radio} />
      <View style={{ zIndex: 1 }}>
        <Icono nombre="plus" tamano={26} color={t.c.sobreCinta} peso="bold" />
      </View>
    </Tocable>
  );
}

/**
 * La barra del teléfono flota sobre el contenido: dos áreas a cada lado y registrar en el
 * centro, al alcance del pulgar y sin tapar nada. Análisis se abre desde Inicio y Movimientos.
 */
function BarraInferior({ area }: { area: string }) {
  const t = useTema();
  // Con letra grande, los nombres de la barra crecen poco para no cortarse ("Movimi…").
  const r = t.texto('rotulo');
  const rotulo = {
    fontSize: Math.min(Number(r.fontSize), 13.5),
    lineHeight: 17,
    letterSpacing: -0.1,
  };
  const ins = useSafeAreaInsets();
  // La barra flota: puede quedar un poco sobre la raya de inicio, como las del sistema.
  const abajo = Math.max(ins.bottom - 10, 12);
  // Con el teclado abierto se quita: subida encima de él, tapaba lo que se está buscando.
  const teclado = useTeclado();
  const pestana = (a: (typeof AREAS)[number]) => {
    const activa = a.nombre === area;
    const color = activa ? t.c.texto : t.c.textoTenue;
    return (
      <Tocable
        key={a.nombre}
        accessibilityRole="tab"
        aria-selected={activa}
        accessibilityLabel={a.etiqueta}
        hundir={0.92}
        onPress={() => irA(a.ruta)}
        estilo={{
          flexGrow: 1,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 3,
          minHeight: 64,
        }}
      >
        <Brinca activo={activa}>
          <Icono nombre={a.icono} tamano={25} color={activa ? t.c.primario : color} />
        </Brinca>
        <Texto
          rol="rotulo"
          color={color}
          lineas={1}
          estilo={[rotulo, activa && { fontFamily: t.fuente('seminegrita') }]}
        >
          {a.etiqueta}
        </Texto>
      </Tocable>
    );
  };
  if (teclado) return null;
  const lados = AREAS.filter((a) => a.nombre !== 'analisis');
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 40 }}
    >
      <Desvanecido alto={abajo + 84} />
      <View
        testID="barra"
        accessibilityRole="tablist"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          marginHorizontal: 12,
          marginBottom: abajo,
          paddingHorizontal: 6,
          borderRadius: 26,
          backgroundColor: t.c.elevada,
          boxShadow: t.sombra.flotante,
        }}
      >
        <View style={{ flex: 1, flexDirection: 'row' }}>{lados.slice(0, 2).map(pestana)}</View>
        <View style={{ paddingHorizontal: 8 }}>
          <BotonRegistrar lado={52} radio={18} />
        </View>
        <View style={{ flex: 1, flexDirection: 'row' }}>{lados.slice(2).map(pestana)}</View>
      </View>
    </View>
  );
}

function Riel({ area, actual }: { area: string; actual: string }) {
  const t = useTema();
  const ins = useSafeAreaInsets();
  const { perfil } = useEspacio();
  const sinLeer = useSinLeer();
  // Un teléfono acostado no tiene altura para todo: van solo los iconos, y caben los siete.
  const bajo = useVentana().alto < 620;
  return (
    <View
      style={{
        width: 88,
        backgroundColor: t.c.superficie,
        boxShadow: t.sombra.tarjeta,
        paddingTop: ins.top + (bajo ? 8 : 16),
        paddingBottom: bajo ? Math.max(ins.bottom, 6) : ins.bottom + 16,
        alignItems: 'center',
        gap: bajo ? 0 : 6,
      }}
    >
      {bajo ? null : <Simbolo tamano={36} />}
      <View style={bajo ? { marginBottom: 6 } : { marginTop: 16, marginBottom: 12 }}>
        <BotonRegistrar lado={bajo ? 46 : 54} radio={bajo ? 16 : 18} />
      </View>
      <View accessibilityRole="tablist" style={{ gap: bajo ? 0 : 4 }}>
        {AREAS.map((a) => {
          const activa = a.nombre === area && actual !== 'avisos';
          return (
            <Pressable
              key={a.nombre}
              accessibilityRole="tab"
              aria-selected={activa}
              accessibilityLabel={a.etiqueta}
              onPress={() => irA(a.ruta)}
              style={{ alignItems: 'center', gap: 4, paddingVertical: bajo ? 4 : 6, width: 80 }}
            >
              <View
                style={{
                  width: 56,
                  height: 32,
                  borderRadius: 16,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: activa ? t.c.primarioSuave : 'transparent',
                }}
              >
                <Icono
                  nombre={a.icono}
                  tamano={22}
                  color={activa ? t.c.primario : t.c.textoSuave}
                />
              </View>
              {bajo ? null : (
                <Texto
                  rol="rotulo"
                  color={activa ? t.c.primario : t.c.textoSuave}
                  lineas={1}
                  estilo={activa ? { fontFamily: t.fuente('seminegrita') } : undefined}
                >
                  {a.etiqueta}
                </Texto>
              )}
            </Pressable>
          );
        })}
      </View>
      <View style={{ flex: 1 }} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Avisos${sinLeer ? `, ${sinLeer} sin leer` : ''}`}
        onPress={() => irA('/avisos')}
        style={{ padding: bajo ? 8 : 10 }}
      >
        <Icono
          nombre="bell"
          tamano={24}
          color={actual === 'avisos' ? t.c.primario : t.c.textoSuave}
        />
        {sinLeer ? (
          <View
            style={{
              position: 'absolute',
              top: 9,
              right: 9,
              width: 11,
              height: 11,
              borderRadius: 6,
              borderWidth: 2,
              borderColor: t.c.superficie,
              backgroundColor: t.c.peligro,
            }}
          />
        ) : null}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ajustes y perfil"
        onPress={() => irA('/ajustes')}
        style={{ padding: bajo ? 4 : 6 }}
      >
        <Avatar
          nombre={perfil.nombre ?? ''}
          imagen={imagenDe(perfil.avatar)}
          tamano={bajo ? 36 : 40}
        />
      </Pressable>
    </View>
  );
}

function BarraLateral({ area, actual }: { area: string; actual: string }) {
  const t = useTema();
  const ins = useSafeAreaInsets();
  const { alto } = useVentana();
  const { perfil, vista, cambiarVista } = useEspacio();
  const sinLeer = useSinLeer();
  const [buscar, setBuscar] = useState('');
  const item = (activa: boolean) => ({
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 12,
    paddingHorizontal: 12,
    minHeight: 44,
    borderRadius: t.radio.md,
    backgroundColor: activa ? t.c.primarioSuave : 'transparent',
  });
  return (
    <View
      style={{
        width: 264,
        backgroundColor: t.c.superficie,
        boxShadow: t.sombra.tarjeta,
        paddingTop: ins.top + 24,
        paddingBottom: ins.bottom + 16,
        paddingHorizontal: 16,
        gap: 16,
      }}
    >
      <View style={{ paddingHorizontal: 8 }}>
        <Marca tamano={40} />
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          borderRadius: t.radio.md,
          paddingHorizontal: 12,
          minHeight: 42,
          backgroundColor: t.c.fondo,
        }}
      >
        <Icono nombre="search" tamano={18} color={t.c.textoTenue} />
        <TextInput
          value={buscar}
          onChangeText={setBuscar}
          placeholder="Buscar movimientos"
          placeholderTextColor={t.c.textoTenue}
          accessibilityLabel="Buscar movimientos"
          returnKeyType="search"
          onSubmitEditing={() => {
            router.navigate({
              pathname: '/movimientos',
              params: { texto: buscar.trim() },
            } as never);
            setBuscar('');
          }}
          style={[
            t.texto('apoyo'),
            {
              flex: 1,
              color: t.c.texto,
              minHeight: 40,
              ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as object) : null),
            },
          ]}
        />
      </View>
      <Boton etiqueta="Registrar" icono="plus" ancho alPresionar={() => irA('/registrar')} />
      {/* En una ventana baja se desplaza: el perfil y Ajustes quedan siempre a mano. */}
      <ScrollView
        style={{ flex: 1, marginHorizontal: -16 }}
        contentContainerStyle={{ gap: 16, paddingHorizontal: 16 }}
        showsVerticalScrollIndicator={false}
      >
        <View accessibilityRole="tablist" style={{ gap: 2 }}>
          {AREAS.map((a) => {
            // En la barra lateral Avisos tiene su propio botón: ahí Inicio no se marca a la vez.
            const activa = a.nombre === area && actual !== 'avisos';
            return (
              <Pressable
                key={a.nombre}
                accessibilityRole="tab"
                aria-selected={activa}
                onPress={() => irA(a.ruta)}
                style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
                  item(activa),
                  hovered && !activa && { backgroundColor: t.c.superficieAlt },
                ]}
              >
                <Icono
                  nombre={a.icono}
                  tamano={22}
                  color={activa ? t.c.primario : t.c.textoSuave}
                />
                <Texto
                  rol={activa ? 'cuerpoFuerte' : 'cuerpo'}
                  color={activa ? t.c.primario : t.c.texto}
                >
                  {a.etiqueta}
                </Texto>
              </Pressable>
            );
          })}
        </View>
        <View style={{ height: 1, backgroundColor: t.c.divisor }} />
        <Pressable
          onPress={() => irA('/avisos')}
          accessibilityRole="button"
          style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
            item(actual === 'avisos'),
            hovered && { backgroundColor: t.c.superficieAlt },
          ]}
        >
          <Icono nombre="bell" tamano={22} color={t.c.textoSuave} />
          <View style={{ flex: 1 }}>
            <Texto rol="cuerpo">Avisos</Texto>
          </View>
          {sinLeer ? (
            <View
              style={{
                minWidth: 22,
                height: 22,
                borderRadius: 11,
                backgroundColor: t.c.primario,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 6,
              }}
            >
              <Texto rol="rotulo" tono="sobrePrimario">
                {sinLeer > 99 ? '99+' : String(sinLeer)}
              </Texto>
            </View>
          ) : null}
        </Pressable>
        <Pressable
          onPress={() => irA('/ayuda')}
          accessibilityRole="button"
          style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
            item(actual === 'ayuda'),
            { marginTop: -12 },
            hovered && { backgroundColor: t.c.superficieAlt },
          ]}
        >
          <Icono nombre="lifebuoy" tamano={22} color={t.c.textoSuave} />
          <Texto rol="cuerpo">Ayuda</Texto>
        </Pressable>
      </ScrollView>
      {alto < 760 ? null : (
        <View
          style={{
            gap: 8,
            padding: 12,
            borderRadius: t.radio.lg,
            backgroundColor: t.c.fondo,
          }}
        >
          <Texto rol="nota" tono="suave">
            Vista
          </Texto>
          <View
            style={{
              flexDirection: 'row',
              backgroundColor: t.c.control,
              borderRadius: t.radio.md,
              padding: 3,
            }}
            accessibilityRole="radiogroup"
            accessibilityLabel="Vista"
          >
            {(['sencilla', 'completa'] as const).map((op) => (
              <Pressable
                key={op}
                accessibilityRole="radio"
                aria-checked={vista === op}
                onPress={() => cambiarVista(op)}
                style={{
                  flex: 1,
                  minHeight: 34,
                  borderRadius: t.radio.md - 2,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: vista === op ? t.c.controlActivo : 'transparent',
                }}
              >
                <Texto
                  rol="etiqueta"
                  tono={vista === op ? 'normal' : 'suave'}
                  estilo={{ fontFamily: t.fuente(vista === op ? 'seminegrita' : 'normal') }}
                >
                  {op === 'sencilla' ? 'Sencilla' : 'Completa'}
                </Texto>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      <Pressable
        onPress={() => irA('/ajustes')}
        accessibilityRole="button"
        accessibilityLabel="Ajustes y perfil"
        style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
          {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            padding: 8,
            borderRadius: t.radio.md,
          },
          hovered && { backgroundColor: t.c.superficieAlt },
        ]}
      >
        <Avatar nombre={perfil.nombre ?? ''} imagen={imagenDe(perfil.avatar)} tamano={36} />
        <View style={{ flex: 1 }}>
          <Texto rol="etiqueta" lineas={1}>
            {perfil.nombre || 'Tu perfil'}
          </Texto>
          <Texto rol="nota" tono="tenue">
            Ajustes
          </Texto>
        </View>
        <Icono nombre="gear" tamano={20} color={t.c.textoTenue} />
      </Pressable>
    </View>
  );
}
