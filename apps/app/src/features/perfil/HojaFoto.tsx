// Tu foto: la tuya, un avatar de Koontar o tus iniciales. Tocar guarda; no hay botón aparte.
import { aMensaje } from '@koontar/core';
import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { PanResponder, Platform, Pressable, View } from 'react-native';

import { useEspacio } from '@/lib/espacio';
import { Avatar, Boton, BotonIcono, Etiqueta, MensajeError, Texto } from '@/ui/componentes';
import { Hoja, useEmergente } from '@/ui/estructura';
import { Icono } from '@/ui/iconos';
import { hapticos } from '@/ui/hapticos';
import { useTema } from '@/ui/tema';

import { AVATARES, imagenDe } from './avatares';
import { elegirFoto, PUEDE_SUBIR, recortar, type FotoElegida } from './foto';
import { acercar, CENTRADA, dibujada, sujetar, ZOOM_MAXIMO, type Encuadre } from './recorte';

const MARCO = 240;

/** Tu foto con su lápiz: al tocarla se cambia. */
export function FotoEditable({ tamano = 52, correo }: { tamano?: number; correo?: string }) {
  const t = useTema();
  const { perfil } = useEspacio();
  const [abierta, setAbierta] = useState(false);
  const avatar = (
    <Avatar
      nombre={perfil.nombre ?? correo ?? ''}
      imagen={imagenDe(perfil.avatar)}
      tamano={tamano}
    />
  );
  // La base aún no la guarda: se ve lo de siempre, sin un botón que falle.
  if (perfil.avatar === undefined) return avatar;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cambiar tu foto"
        onPress={() => setAbierta(true)}
        style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
      >
        {avatar}
        <View
          style={{
            position: 'absolute',
            right: -4,
            bottom: -4,
            width: 24,
            height: 24,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: t.c.superficie,
            boxShadow: t.sombra.ficha,
          }}
        >
          <Icono nombre="camera" tamano={14} color={t.c.primario} />
        </View>
      </Pressable>
      {abierta ? <HojaFoto alCerrar={() => setAbierta(false)} /> : null}
    </>
  );
}

function HojaFoto({ alCerrar }: { alCerrar: () => void }) {
  const t = useTema();
  const emergente = useEmergente();
  const { perfil, actualizarPerfil } = useEspacio();
  const [foto, setFoto] = useState<FotoElegida | null>(null);
  const [encuadre, setEncuadre] = useState<Encuadre>(CENTRADA);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => foto?.soltar(), [foto]);

  const poner = async (avatar: string | null) => {
    setError(null);
    try {
      await actualizarPerfil({ avatar });
      return true;
    } catch (e) {
      setError(aMensaje(e));
      return false;
    }
  };
  const elegir = async () => {
    setError(null);
    try {
      const nueva = await elegirFoto();
      if (!nueva) return;
      setEncuadre(CENTRADA);
      setFoto(nueva);
    } catch (e) {
      setError(e instanceof Error ? e.message : aMensaje(e));
    }
  };
  const guardarFoto = async () => {
    if (!foto) return;
    setOcupado(true);
    let lista: string;
    try {
      lista = await recortar(foto, encuadre, MARCO);
    } catch (e) {
      setError(e instanceof Error ? e.message : aMensaje(e));
      setOcupado(false);
      return;
    }
    const bien = await poner(lista);
    setOcupado(false);
    if (!bien) return;
    emergente('Tu foto está puesta');
    alCerrar();
  };

  if (foto)
    return (
      <Hoja
        visible
        corta
        titulo="Encuadra tu foto"
        alCerrar={() => setFoto(null)}
        pie={
          <View style={{ gap: t.esp.sm }}>
            {error ? <MensajeError>{error}</MensajeError> : null}
            <Boton
              etiqueta="Usar esta foto"
              icono="check"
              ancho
              cargando={ocupado}
              alPresionar={() => void guardarFoto()}
            />
          </View>
        }
      >
        <Recorte foto={foto} encuadre={encuadre} alMover={setEncuadre} />
      </Hoja>
    );

  const esFoto = !!perfil.avatar?.startsWith('data:');
  const actual = AVATARES.find((a) => a.clave === perfil.avatar);
  return (
    <Hoja visible corta titulo="Tu foto" alCerrar={alCerrar}>
      <View style={{ gap: t.esp.xl }}>
        <View style={{ alignItems: 'center', gap: t.esp.md }}>
          <Avatar nombre={perfil.nombre ?? ''} imagen={imagenDe(perfil.avatar)} tamano={104} />
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: t.esp.sm,
            }}
          >
            {PUEDE_SUBIR ? (
              <Boton
                etiqueta={esFoto ? 'Cambiar foto' : 'Subir una foto'}
                icono="camera"
                tamano="sm"
                alPresionar={() => void elegir()}
              />
            ) : null}
            {perfil.avatar ? (
              <Boton
                etiqueta="Usar mis iniciales"
                variante="secundario"
                tamano="sm"
                alPresionar={() => void poner(null)}
              />
            ) : null}
          </View>
          <Texto rol="nota" tono="tenue" alinear="center">
            Solo la ves tú.
          </Texto>
          {error ? <MensajeError>{error}</MensajeError> : null}
        </View>
        <View style={{ gap: t.esp.md }}>
          <Etiqueta>O elige un avatar</Etiqueta>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Avatares"
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'center',
              alignSelf: 'center',
              // De cuatro en cuatro también en la computadora: así ninguna fila queda coja.
              maxWidth: 340,
              gap: 14,
            }}
          >
            {AVATARES.map((a) => {
              const puesto = a === actual;
              return (
                <Pressable
                  key={a.clave}
                  accessibilityRole="radio"
                  accessibilityLabel={a.nombre}
                  aria-checked={puesto}
                  onPress={() => {
                    hapticos.toque();
                    void poner(a.clave);
                  }}
                  style={({ pressed }) => ({
                    padding: 3,
                    borderRadius: 40,
                    borderWidth: 2,
                    borderColor: puesto ? t.c.primario : 'transparent',
                    opacity: pressed ? 0.8 : 1,
                  })}
                >
                  <Avatar nombre="" imagen={imagenDe(a.clave)} tamano={58} />
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Hoja>
  );
}

/** La foto se arrastra con el dedo y se acerca con dos dedos, la rueda o los botones. */
function Recorte({
  foto,
  encuadre,
  alMover,
}: {
  foto: FotoElegida;
  encuadre: Encuadre;
  alMover: (f: (e: Encuadre) => Encuadre) => void;
}) {
  const t = useTema();
  const [gestos] = useState(() => {
    let ultimo = { x: 0, y: 0, dedos: 0, separa: 0 };
    const leer = (toques: readonly { pageX: number; pageY: number }[]) => {
      const [a, b] = toques;
      return {
        x: a && b ? (a.pageX + b.pageX) / 2 : (a?.pageX ?? 0),
        y: a && b ? (a.pageY + b.pageY) / 2 : (a?.pageY ?? 0),
        dedos: Math.min(2, toques.length),
        separa: a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0,
      };
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        ultimo = leer(e.nativeEvent.touches.length ? e.nativeEvent.touches : [e.nativeEvent]);
      },
      onPanResponderMove: (e) => {
        const antes = ultimo;
        const ahora = leer(e.nativeEvent.touches.length ? e.nativeEvent.touches : [e.nativeEvent]);
        ultimo = ahora;
        // Al poner o quitar un dedo el centro salta: ese movimiento no cuenta.
        if (antes.dedos !== ahora.dedos) return;
        const veces = antes.separa > 0 && ahora.separa > 0 ? ahora.separa / antes.separa : 1;
        alMover((v) => {
          const z = acercar(foto, v, veces, MARCO);
          return sujetar(
            foto,
            { ...z, x: z.x + ahora.x - antes.x, y: z.y + ahora.y - antes.y },
            MARCO,
          );
        });
      },
    });
  });
  const caja = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = caja.current as unknown as HTMLElement | null;
    if (!el) return;
    const rueda = (e: WheelEvent) => {
      e.preventDefault();
      alMover((v) => acercar(foto, v, Math.exp(-e.deltaY / 400), MARCO));
    };
    el.addEventListener('wheel', rueda, { passive: false });
    return () => el.removeEventListener('wheel', rueda);
  }, [foto, alMover]);

  const d = dibujada(foto, encuadre.zoom, MARCO);
  const zoom = (veces: number) => alMover((v) => acercar(foto, v, veces, MARCO));
  const mover = (x: number, y: number) =>
    alMover((v) => sujetar(foto, { ...v, x: v.x + x, y: v.y + y }, MARCO));
  return (
    <View style={{ alignItems: 'center', gap: t.esp.lg }}>
      <View
        ref={caja}
        {...gestos.panHandlers}
        tabIndex={0}
        accessibilityRole="image"
        accessibilityLabel="Tu foto. Muévela con las flechas y acércala con más y menos."
        {...((Platform.OS === 'web'
          ? {
              onKeyDown: (e: { key: string; preventDefault: () => void }) => {
                const paso: Record<string, () => void> = {
                  ArrowLeft: () => mover(-10, 0),
                  ArrowRight: () => mover(10, 0),
                  ArrowUp: () => mover(0, -10),
                  ArrowDown: () => mover(0, 10),
                  '+': () => zoom(1.2),
                  '-': () => zoom(1 / 1.2),
                };
                if (!paso[e.key]) return;
                e.preventDefault();
                paso[e.key]!();
              },
            }
          : {}) as object)}
        style={{
          width: MARCO,
          height: MARCO,
          borderRadius: MARCO / 2,
          overflow: 'hidden',
          backgroundColor: t.c.superficieAlt,
          // Sin esto, el navegador se lleva el gesto para desplazar la página.
          ...({ cursor: 'grab', touchAction: 'none' } as object),
        }}
      >
        <Image
          source={{ uri: foto.uri }}
          pointerEvents="none"
          contentFit="fill"
          style={{
            position: 'absolute',
            width: d.ancho,
            height: d.alto,
            left: (MARCO - d.ancho) / 2 + encuadre.x,
            top: (MARCO - d.alto) / 2 + encuadre.y,
          }}
        />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.lg }}>
        <BotonIcono icono="minus" etiqueta="Alejar" relieve alPresionar={() => zoom(1 / 1.25)} />
        <Texto rol="nota" tono="suave">
          {encuadre.zoom >= ZOOM_MAXIMO ? 'Más cerca no se puede' : 'Arrástrala y acércala'}
        </Texto>
        <BotonIcono icono="plus" etiqueta="Acercar" relieve alPresionar={() => zoom(1.25)} />
      </View>
    </View>
  );
}
