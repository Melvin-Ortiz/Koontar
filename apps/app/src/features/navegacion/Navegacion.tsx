import { sombra } from '@koontar/tokens';
// Navegación por tamaño de ventana: barra inferior en teléfono, riel de iconos en tablet y
// barra lateral completa con buscador en escritorio.
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useEspacio } from '@/lib/espacio';
import { useAvisos } from '@/lib/datos';
import { Avatar, Boton, Texto } from '@/ui/componentes';
import { hapticos } from '@/ui/hapticos';
import { Icono } from '@/ui/iconos';
import { Marca, Simbolo } from '@/ui/marca';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import { AREAS, areaDeRuta, ES_AREA } from './areas';

function useSinLeer(): number {
  const q = useAvisos();
  return (q.data ?? []).filter((a) => !a.leido_en).length;
}

/** `actual` es la ruta sin grupos: 'index', 'movimientos', 'movimiento/[id]'… */
export function Navegacion({ actual }: { actual: string }) {
  const v = useVentana();
  const area = areaDeRuta(actual);
  if (v.grande) return <BarraLateral area={area} actual={actual} />;
  if (v.clase === 'tablet') return <Riel area={area} actual={actual} />;
  if (!ES_AREA.has(actual)) return null;
  return <BarraInferior area={area} />;
}

function irA(ruta: string) {
  hapticos.toque();
  router.navigate(ruta as never);
}

function BarraInferior({ area }: { area: string }) {
  const t = useTema();
  // Con letra grande, los nombres de la barra crecen poco para no cortarse ("Movimi…").
  const r = t.texto('rotulo');
  const rotuloBarra =
    typeof r.fontSize === 'number' && t.escalaLetra > 1.1
      ? { fontSize: (r.fontSize / t.escalaLetra) * 1.1, lineHeight: undefined }
      : undefined;
  const ins = useSafeAreaInsets();
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Registrar movimiento"
        onPress={() => irA('/registrar')}
        style={({ pressed }) => ({
          position: 'absolute',
          right: 16,
          top: -72,
          width: 60,
          height: 60,
          borderRadius: 30,
          backgroundColor: pressed ? t.c.primarioPresionado : t.c.primario,
          alignItems: 'center',
          justifyContent: 'center',
          ...(Platform.OS === 'web' ? { boxShadow: sombra.flotanteWeb } : sombra.flotanteNativa),
        })}
      >
        <Icono nombre="plus" tamano={28} color={t.c.sobrePrimario} peso="bold" />
      </Pressable>
      <View
        accessibilityRole="tablist"
        style={{
          flexDirection: 'row',
          backgroundColor: t.c.superficie,
          borderTopWidth: 1,
          borderTopColor: t.c.divisor,
          paddingBottom: ins.bottom,
        }}
      >
        {AREAS.map((a) => {
          const activa = a.nombre === area;
          return (
            <Pressable
              key={a.nombre}
              accessibilityRole="tab"
              accessibilityState={{ selected: activa }}
              accessibilityLabel={a.etiqueta}
              onPress={() => irA(a.ruta)}
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                paddingTop: 8,
                paddingBottom: 6,
                gap: 2,
                minHeight: 56,
              }}
            >
              <Icono
                nombre={a.icono}
                tamano={24}
                color={activa ? t.c.primario : t.c.textoTenue}
                peso={activa ? 'fill' : 'regular'}
              />
              <Texto
                rol="rotulo"
                color={activa ? t.c.primario : t.c.textoTenue}
                lineas={1}
                estilo={rotuloBarra}
              >
                {a.etiqueta}
              </Texto>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Riel({ area, actual }: { area: string; actual: string }) {
  const t = useTema();
  const ins = useSafeAreaInsets();
  const { perfil } = useEspacio();
  const sinLeer = useSinLeer();
  return (
    <View
      style={{
        width: 88,
        backgroundColor: t.c.superficie,
        borderRightWidth: 1,
        borderRightColor: t.c.divisor,
        paddingTop: ins.top + 16,
        paddingBottom: ins.bottom + 16,
        alignItems: 'center',
        gap: 6,
      }}
    >
      <Simbolo tamano={36} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Registrar movimiento"
        onPress={() => irA('/registrar')}
        style={({ pressed }) => ({
          marginTop: 16,
          marginBottom: 12,
          width: 56,
          height: 56,
          borderRadius: 16,
          backgroundColor: pressed ? t.c.primarioPresionado : t.c.primario,
          alignItems: 'center',
          justifyContent: 'center',
        })}
      >
        <Icono nombre="plus" tamano={26} color={t.c.sobrePrimario} peso="bold" />
      </Pressable>
      <View accessibilityRole="tablist" style={{ gap: 4 }}>
        {AREAS.map((a) => {
          const activa = a.nombre === area && actual !== 'avisos';
          return (
            <Pressable
              key={a.nombre}
              accessibilityRole="tab"
              accessibilityState={{ selected: activa }}
              accessibilityLabel={a.etiqueta}
              onPress={() => irA(a.ruta)}
              style={{ alignItems: 'center', gap: 4, paddingVertical: 6, width: 80 }}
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
                  peso={activa ? 'fill' : 'regular'}
                />
              </View>
              <Texto rol="rotulo" color={activa ? t.c.primario : t.c.textoSuave} lineas={1}>
                {a.etiqueta}
              </Texto>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flex: 1 }} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Avisos${sinLeer ? `, ${sinLeer} sin leer` : ''}`}
        onPress={() => irA('/avisos')}
        style={{ padding: 10 }}
      >
        <Icono
          nombre="bell"
          tamano={24}
          color={actual === 'avisos' ? t.c.primario : t.c.textoSuave}
          peso={sinLeer ? 'fill' : 'regular'}
        />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ajustes y perfil"
        onPress={() => irA('/ajustes')}
        style={{ padding: 6 }}
      >
        <Avatar nombre={perfil.nombre ?? ''} tamano={40} />
      </Pressable>
    </View>
  );
}

function BarraLateral({ area, actual }: { area: string; actual: string }) {
  const t = useTema();
  const ins = useSafeAreaInsets();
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
        borderRightWidth: 1,
        borderRightColor: t.c.divisor,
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
          borderWidth: 1,
          borderColor: t.c.borde,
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
            t.texto('etiqueta'),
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
      <View accessibilityRole="tablist" style={{ gap: 2 }}>
        {AREAS.map((a) => {
          // En la barra lateral Avisos tiene su propio botón: ahí Inicio no se marca a la vez.
          const activa = a.nombre === area && actual !== 'avisos';
          return (
            <Pressable
              key={a.nombre}
              accessibilityRole="tab"
              accessibilityState={{ selected: activa }}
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
                peso={activa ? 'fill' : 'regular'}
              />
              <Texto rol="cuerpoFuerte" color={activa ? t.c.primario : t.c.texto}>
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
      <View style={{ flex: 1 }} />
      <View
        style={{
          gap: 8,
          padding: 12,
          borderRadius: t.radio.lg,
          backgroundColor: t.c.fondo,
          borderWidth: 1,
          borderColor: t.c.borde,
        }}
      >
        <Texto rol="nota" tono="suave">
          Vista
        </Texto>
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: t.c.superficieAlt,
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
              accessibilityState={{ checked: vista === op }}
              onPress={() => cambiarVista(op)}
              style={{
                flex: 1,
                minHeight: 34,
                borderRadius: t.radio.md - 2,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: vista === op ? t.c.superficie : 'transparent',
              }}
            >
              <Texto rol="etiqueta" tono={vista === op ? 'normal' : 'suave'}>
                {op === 'sencilla' ? 'Sencilla' : 'Completa'}
              </Texto>
            </Pressable>
          ))}
        </View>
      </View>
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
        <Avatar nombre={perfil.nombre ?? ''} tamano={36} />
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
