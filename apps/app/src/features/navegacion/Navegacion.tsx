// Navegación por tamaño de ventana: barra inferior en teléfono, riel de iconos en tablet y
// barra lateral completa con buscador en escritorio.
import { lateral } from '@koontar/tokens';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useEspacio } from '@/lib/espacio';
import { useAvisos, useInicio } from '@/lib/datos';
import { imagenDe } from '@/features/perfil/avatares';
import { Avatar, Segmentado, Texto } from '@/ui/componentes';
import { Desvanecido, FondoCinta } from '@/ui/cinta';
import { hapticos } from '@/ui/hapticos';
import { Icono, type NombreIcono } from '@/ui/iconos';
import { CasillaIcono, FichaElegida, FondoLateral, Tecla } from '@/ui/lateral';
import { Marca, Simbolo } from '@/ui/marca';
import { Brinca, Onda, Tocable } from '@/ui/movimiento';
import { TemaOscuro, useTema } from '@/ui/tema';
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
  const ins = useSafeAreaInsets();
  // Un teléfono acostado no tiene altura para todo: van solo los iconos, pegados al borde.
  const bajo = useVentana().alto < 620;
  const margen = bajo ? 0 : 8;
  return (
    <View
      style={{
        width: bajo ? 92 : 100,
        paddingLeft: margen,
        paddingTop: bajo ? 0 : Math.max(ins.top, margen),
        paddingBottom: bajo ? 0 : Math.max(ins.bottom, margen),
      }}
    >
      <TemaOscuro paleta={lateral}>
        <PanelRiel area={area} actual={actual} bajo={bajo} />
      </TemaOscuro>
    </View>
  );
}

function PanelRiel({ area, actual, bajo }: { area: string; actual: string; bajo: boolean }) {
  const t = useTema();
  const ins = useSafeAreaInsets();
  const { perfil } = useEspacio();
  const sinLeer = useSinLeer();
  const radio = bajo ? 0 : t.radio.xl;
  return (
    <View
      style={{
        flex: 1,
        borderRadius: radio,
        boxShadow: t.sombra.tinta,
        paddingTop: bajo ? ins.top + 8 : 18,
        paddingBottom: bajo ? Math.max(ins.bottom, 6) : 14,
        alignItems: 'center',
        gap: bajo ? 0 : 6,
      }}
    >
      {/* En lo estrecho los nombres quedan sobre la cinta: va más apagada para que se lean. */}
      <FondoLateral radio={radio} fuerza={0.5} />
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

/** Cada renglón del panel, y dónde empieza cada uno: la ficha viaja sin tener que medir. */
const RENGLON = 46;
const PASO = RENGLON + 4;
const SEPARA = 14;
const ABAJO = AREAS.length * PASO + SEPARA * 2 - 3;
/** El panel flota con un margen: junto a él suma lo mismo que medía pegado al borde. */
const ANCHO = 264;
const MARGEN = 12;

function BarraLateral({ area, actual }: { area: string; actual: string }) {
  const ins = useSafeAreaInsets();
  return (
    <View
      style={{
        width: ANCHO,
        paddingLeft: MARGEN,
        paddingTop: Math.max(ins.top, MARGEN),
        paddingBottom: Math.max(ins.bottom, MARGEN),
      }}
    >
      <TemaOscuro paleta={lateral}>
        <PanelLateral area={area} actual={actual} />
      </TemaOscuro>
    </View>
  );
}

function PanelLateral({ area, actual }: { area: string; actual: string }) {
  const t = useTema();
  const { alto } = useVentana();
  const { perfil, vista, cambiarVista } = useEspacio();
  const inicio = useInicio();
  const sinLeer = useSinLeer();
  // Avisos y Ayuda tienen su propio renglón: ahí el área de la que cuelgan no se marca a la vez.
  const sitio = AREAS.findIndex((a) => a.nombre === area);
  const y =
    actual === 'avisos'
      ? ABAJO
      : actual === 'ayuda'
        ? ABAJO + PASO
        : sitio >= 0
          ? sitio * PASO
          : null;
  const bajo = alto < 780;
  return (
    <View
      style={{
        flex: 1,
        borderRadius: t.radio.xl,
        boxShadow: t.sombra.tinta,
        paddingTop: bajo ? 18 : 24,
        paddingBottom: 12,
        paddingHorizontal: 14,
        gap: bajo ? 12 : 16,
      }}
    >
      <FondoLateral radio={t.radio.xl} />
      <View style={{ paddingHorizontal: 8, paddingBottom: bajo ? 0 : 4 }}>
        <Marca tamano={40} />
      </View>
      <Buscador />
      <Tocable
        accessibilityRole="button"
        accessibilityLabel="Registrar movimiento"
        onPress={() => irA('/registrar')}
        estilo={{
          minHeight: 50,
          borderRadius: t.radio.md,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 14,
          gap: 10,
          backgroundColor: t.c.cinta[1],
          boxShadow: t.sombra.cinta,
        }}
      >
        {inicio.data && !inicio.data.tiene_movimientos ? (
          <Onda radio={t.radio.md} color={t.c.cinta[2]} />
        ) : null}
        <FondoCinta radio={t.radio.md} ancho />
        <View style={{ zIndex: 1 }}>
          <Icono nombre="plus" tamano={20} color={t.c.sobreCinta} peso="bold" />
        </View>
        <View style={{ flex: 1 }}>
          <Texto rol="cuerpoFuerte" color={t.c.sobreCinta}>
            Registrar
          </Texto>
        </View>
        <Tecla sobreCinta>N</Tecla>
      </Tocable>
      {/* En una ventana baja se desplaza: el perfil y Ajustes quedan siempre a mano. */}
      <ScrollView
        style={{ flex: 1, marginHorizontal: -14 }}
        contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 4 }}
        showsVerticalScrollIndicator={false}
      >
        <View>
          <FichaElegida y={y} alto={RENGLON} />
          <View accessibilityRole="tablist" style={{ gap: PASO - RENGLON }}>
            {AREAS.map((a) => (
              <Renglon
                key={a.nombre}
                papel="tab"
                icono={a.icono}
                etiqueta={a.etiqueta}
                activa={a.nombre === area && actual !== 'avisos' && actual !== 'ayuda'}
                alPresionar={() => irA(a.ruta)}
              />
            ))}
          </View>
          <View
            style={{
              height: 1,
              marginVertical: SEPARA,
              marginHorizontal: 8,
              backgroundColor: t.c.divisor,
            }}
          />
          <View style={{ gap: PASO - RENGLON }}>
            <Renglon
              papel="button"
              icono="bell"
              etiqueta="Avisos"
              lectura={sinLeer ? `Avisos, ${sinLeer} sin leer` : undefined}
              activa={actual === 'avisos'}
              alPresionar={() => irA('/avisos')}
            >
              {sinLeer ? (
                <View
                  style={{
                    minWidth: 24,
                    height: 24,
                    borderRadius: 12,
                    backgroundColor: t.c.sobreTinta,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: 7,
                  }}
                >
                  <Texto
                    rol="rotulo"
                    color={t.c.fondo}
                    estilo={{ fontFamily: t.fuente('negrita') }}
                  >
                    {sinLeer > 99 ? '99+' : String(sinLeer)}
                  </Texto>
                </View>
              ) : null}
            </Renglon>
            <Renglon
              papel="button"
              icono="lifebuoy"
              etiqueta="Ayuda"
              activa={actual === 'ayuda'}
              alPresionar={() => irA('/ayuda')}
            />
          </View>
        </View>
      </ScrollView>
      {bajo ? null : (
        <View style={{ gap: 8 }}>
          <View style={{ paddingHorizontal: 8 }}>
            <Texto rol="nota" tono="suave">
              Vista
            </Texto>
          </View>
          <Segmentado
            ancho
            etiqueta="Vista"
            opciones={[
              { valor: 'sencilla', etiqueta: 'Sencilla' },
              { valor: 'completa', etiqueta: 'Completa' },
            ]}
            valor={vista}
            alCambiar={cambiarVista}
          />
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
        <Avatar nombre={perfil.nombre ?? ''} imagen={imagenDe(perfil.avatar)} tamano={38} />
        <View style={{ flex: 1 }}>
          <Texto rol="etiqueta" lineas={1} estilo={{ fontFamily: t.fuente('seminegrita') }}>
            {perfil.nombre || 'Tu perfil'}
          </Texto>
          <Texto rol="nota" tono="suave">
            Ajustes
          </Texto>
        </View>
        <Icono nombre="gear" tamano={20} color={t.c.textoSuave} />
      </Pressable>
    </View>
  );
}

function Renglon({
  papel,
  icono,
  etiqueta,
  lectura,
  activa,
  alPresionar,
  children,
}: {
  papel: 'tab' | 'button';
  icono: NombreIcono;
  etiqueta: string;
  /** Lo que se oye, si dice más que la etiqueta. */
  lectura?: string;
  activa: boolean;
  alPresionar: () => void;
  children?: ReactNode;
}) {
  const t = useTema();
  return (
    <Pressable
      accessibilityRole={papel}
      aria-selected={papel === 'tab' ? activa : undefined}
      aria-current={papel === 'button' && activa ? 'page' : undefined}
      accessibilityLabel={lectura ?? etiqueta}
      onPress={alPresionar}
      style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingLeft: 7,
          paddingRight: 11,
          height: RENGLON,
          borderRadius: t.radio.md,
        },
        hovered && !activa && { backgroundColor: t.c.superficieAlt },
      ]}
    >
      <CasillaIcono activa={activa}>
        <Brinca activo={activa}>
          <Icono
            nombre={icono}
            tamano={activa ? 20 : 22}
            color={activa ? t.c.sobreCinta : t.c.textoSuave}
          />
        </Brinca>
      </CasillaIcono>
      <View style={{ flex: 1 }}>
        <Texto rol={activa ? 'cuerpoFuerte' : 'cuerpo'} lineas={1}>
          {etiqueta}
        </Texto>
      </View>
      {children}
    </Pressable>
  );
}

function Buscador() {
  const t = useTema();
  const [buscar, setBuscar] = useState('');
  const [dentro, setDentro] = useState(false);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderRadius: t.radio.md,
        paddingLeft: 12,
        paddingRight: 9,
        minHeight: 44,
        backgroundColor: t.c.control,
        borderWidth: 1,
        borderColor: dentro ? t.c.foco : t.c.borde,
      }}
    >
      <Icono nombre="search" tamano={18} color={t.c.textoTenue} />
      <TextInput
        value={buscar}
        onChangeText={setBuscar}
        onFocus={() => setDentro(true)}
        onBlur={() => setDentro(false)}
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
            minWidth: 0,
            color: t.c.texto,
            minHeight: 40,
            ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as object) : null),
          },
        ]}
      />
      {dentro ? null : <Tecla>/</Tecla>}
    </View>
  );
}
