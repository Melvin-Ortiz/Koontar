// Estructura de pantalla: contenedor, cabecera, estados (vacío, error, sin conexión),
// hoja o panel lateral, y el aviso emergente con Deshacer.
import { anchoFormulario, anchoLectura, oscuro } from '@koontar/tokens';
import { aMensaje, tipoError } from '@koontar/core';
import { router } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { alCambiarRed } from '@/lib/red';

import { Boton, BotonIcono, Texto } from './componentes';
import { Icono, type NombreIcono } from './iconos';
import { Aparece } from './movimiento';
import { Ilustracion, type NombreIlustracion } from './ilustraciones';
import type { RefVista } from './primeraVista';
import { AltoBanda } from './primeraVista';
import { useRespiro } from './respiro';
import { ContextoHolgado } from './crece';
import { useTema } from './tema';
import { useVentana } from './ventana';

// ------------------------------------------------------------------ pantalla

/** Un botón de abajo: su aire de siempre, o justo encima de la raya de inicio si la hay. */
const sobreLaRaya = (aire: number, raya: number) => Math.max(aire, raya > 0 ? raya + 4 : 0);

/** Sobre el pie flotante, lo que se desplaza se va apagando en esta franja. */
const DESVANECE = 24;

/**
 * Contenedor de una pantalla. Usa todo el ancho (las pantallas de datos no se encajonan);
 * `ancho="lectura"` o `"formulario"` limita el ancho solo para texto largo y formularios.
 */
export function Pantalla({
  children,
  desplazar = true,
  ancho = 'completo',
  alRefrescar,
  refrescando,
  estilo,
  pie,
  refPie,
  junta,
  respira,
  cabecera,
}: {
  children: ReactNode;
  /** Pieza a todo el ancho, sin márgenes, encima del contenido (una escena, por ejemplo). */
  cabecera?: ReactNode;
  desplazar?: boolean;
  ancho?: 'completo' | 'lectura' | 'formulario';
  alRefrescar?: () => void;
  refrescando?: boolean;
  estilo?: StyleProp<ViewStyle>;
  pie?: ReactNode;
  /** Para medir hasta dónde se ve sin bajar. */
  refPie?: RefVista;
  /** Los bloques van más juntos: en un teléfono bajito cabe más sin bajar. */
  junta?: boolean;
  /** Una lista propia, sin el desplazamiento de esta pantalla, que también se acomoda. */
  respira?: boolean;
}) {
  const t = useTema();
  const v = useVentana();
  const ins = useSafeAreaInsets();
  const relleno = v.clase === 'telefono' ? t.esp.lg : v.clase === 'tablet' ? t.esp.xl : t.esp.xxl;
  const telefono = v.clase === 'telefono';
  const separa = !telefono ? t.esp.xl : junta ? 14 : 20;
  // Donde un teclado ya reparte el alto a la medida, no hace falta.
  const acomoda = telefono && (respira ?? desplazar) && !refPie;
  const raiz = useRef<ComponentRef<typeof View>>(null);
  useRespiro(raiz, acomoda, `${!!alRefrescar}${!!cabecera}`);
  const maximo =
    ancho === 'lectura' ? anchoLectura : ancho === 'formulario' ? anchoFormulario : undefined;
  const interior: StyleProp<ViewStyle> = [
    {
      paddingHorizontal: relleno,
      paddingTop: (v.clase === 'telefono' ? t.esp.lg : t.esp.xl) + (cabecera ? 0 : ins.top),
      paddingBottom: (v.clase === 'telefono' ? 128 : t.esp.xxxl) + ins.bottom,
      gap: separa,
      width: '100%',
      maxWidth: maximo ? maximo + relleno * 2 : undefined,
      alignSelf: 'center',
    },
    estilo,
  ];
  const pantalla = (
    <View ref={raiz} style={{ flex: 1, backgroundColor: t.c.fondo }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {desplazar ? (
          <ScrollView
            contentContainerStyle={cabecera ? { flexGrow: 1 } : interior}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              alRefrescar ? (
                <RefreshControl
                  refreshing={!!refrescando}
                  onRefresh={alRefrescar}
                  tintColor={t.c.primario}
                />
              ) : undefined
            }
          >
            {cabecera ? (
              <>
                {cabecera}
                <Aparece marca="contenido" estilo={interior}>
                  {children}
                </Aparece>
              </>
            ) : (
              <Aparece marca="contenido" estilo={{ gap: separa }}>
                {children}
              </Aparece>
            )}
          </ScrollView>
        ) : (
          <View testID="contenido" style={[{ flex: 1 }, interior]}>
            {children}
          </View>
        )}
        {pie && v.amplia ? (
          // Una tarjeta más: con el aire del panel de al lado y los bordes de las de arriba. Lo que
          // pasa por debajo se desvanece antes de llegar.
          <View
            pointerEvents="box-none"
            style={[
              {
                marginTop: -DESVANECE,
                paddingTop: DESVANECE,
                paddingHorizontal: relleno,
                // Termina a la misma altura que el panel.
                paddingBottom: Math.max(v.ancho >= 1280 ? 12 : 8, ins.bottom),
              },
              Platform.OS === 'web'
                ? ({
                    backgroundImage: `linear-gradient(180deg, ${t.c.fondo}00 0px, ${t.c.fondo} ${DESVANECE}px)`,
                  } as unknown as ViewStyle)
                : null,
            ]}
          >
            <View
              ref={refPie}
              style={{
                width: '100%',
                maxWidth: maximo,
                alignSelf: 'center',
                paddingHorizontal: t.esp.xl,
                paddingVertical: t.esp.md,
                borderRadius: t.radio.xl,
                backgroundColor: t.c.superficie,
                boxShadow: t.sombra.flotante,
              }}
            >
              {pie}
            </View>
          </View>
        ) : pie ? (
          <View
            ref={refPie}
            style={{
              paddingHorizontal: relleno,
              paddingTop: t.esp.md,
              paddingBottom: sobreLaRaya(t.esp.md, ins.bottom),
              backgroundColor: t.c.superficie,
              borderTopLeftRadius: t.radio.xl,
              borderTopRightRadius: t.radio.xl,
              boxShadow: t.sombra.flotante,
            }}
          >
            <View style={{ width: '100%', maxWidth: maximo, alignSelf: 'center' }}>{pie}</View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </View>
  );
  return (
    <ContextoHolgado.Provider value={v.amplia && ancho === 'formulario' && !!pie}>
      {pantalla}
    </ContextoHolgado.Provider>
  );
}

/** Cabecera de página: título, subtítulo, volver y acciones. */
export function Cabecera({
  titulo,
  subtitulo,
  volver,
  acciones,
  encima,
}: {
  titulo: string;
  subtitulo?: string;
  volver?: boolean | (() => void);
  acciones?: ReactNode;
  encima?: ReactNode;
}) {
  const t = useTema();
  const v = useVentana();
  const [ancho, setAncho] = useState(0);
  const rol = v.clase === 'telefono' ? 'titulo' : 'display';
  const base = Number(t.texto(rol).fontSize);
  // Un título largo se achica para caber en una línea antes de partirse en dos.
  const tam = ancho > 0 ? Math.min(base, ancho / (titulo.length * 0.58)) : base;
  return (
    <View style={{ gap: t.esp.xs }}>
      {encima}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.sm, minHeight: 48 }}>
        {volver ? (
          <BotonIcono
            icono="caret-left"
            etiqueta="Volver"
            relieve
            alPresionar={
              typeof volver === 'function'
                ? volver
                : () => (router.canGoBack() ? router.back() : router.replace('/'))
            }
          />
        ) : null}
        <View
          style={{ flex: 1, minWidth: 0, gap: 2 }}
          onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
        >
          <Texto
            rol={rol}
            rolAccesible="header"
            lineas={tam < 20 || t.escalaLetra > 1 ? 2 : 1}
            estilo={
              tam < base
                ? { fontSize: Math.max(20, tam), lineHeight: Math.max(26, tam * 1.2) }
                : null
            }
          >
            {titulo}
          </Texto>
          {subtitulo ? (
            <Texto rol="apoyo" tono="suave" lineas={t.escalaLetra > 1 ? 2 : 1}>
              {subtitulo}
            </Texto>
          ) : null}
        </View>
        {acciones ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.xs }}>
            {acciones}
          </View>
        ) : null}
      </View>
    </View>
  );
}

// ------------------------------------------------------------------ estados

export function EstadoVacio({
  ilustracion,
  icono,
  titulo,
  texto,
  accion,
  secundaria,
  compacto,
}: {
  ilustracion?: NombreIlustracion;
  icono?: NombreIcono;
  titulo: string;
  texto?: string;
  accion?: { etiqueta: string; alPresionar: () => void; icono?: NombreIcono };
  secundaria?: { etiqueta: string; alPresionar: () => void };
  compacto?: boolean;
}) {
  const t = useTema();
  return (
    <View
      style={{
        alignItems: 'center',
        gap: t.esp.md,
        paddingVertical: compacto ? t.esp.xl : t.esp.xxxl,
        paddingHorizontal: t.esp.lg,
      }}
    >
      {ilustracion ? (
        <Ilustracion nombre={ilustracion} tamano={compacto ? 120 : 180} />
      ) : icono ? (
        <View
          style={{
            width: compacto ? 64 : 88,
            height: compacto ? 64 : 88,
            borderRadius: compacto ? 20 : 28,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: t.c.primarioSuave,
          }}
        >
          <Icono nombre={icono} tamano={compacto ? 32 : 44} color={t.c.primario} />
        </View>
      ) : null}
      <Texto rol="subtitulo" alinear="center">
        {titulo}
      </Texto>
      {texto ? (
        <Texto rol="apoyo" tono="suave" alinear="center" estilo={{ maxWidth: 420 }}>
          {texto}
        </Texto>
      ) : null}
      {accion || secundaria ? (
        // Centrados: un botón solo se ajusta a su texto y quedaba pegado a la izquierda.
        <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: t.esp.xs }}>
          {accion ? (
            <View>
              <Boton
                etiqueta={accion.etiqueta}
                icono={accion.icono}
                alPresionar={accion.alPresionar}
              />
            </View>
          ) : null}
          {secundaria ? (
            <View>
              <Boton
                variante="fantasma"
                etiqueta={secundaria.etiqueta}
                alPresionar={secundaria.alPresionar}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const TEXTO_ERROR: Record<
  ReturnType<typeof tipoError>,
  { titulo: string; ilustracion: NombreIlustracion }
> = {
  sin_conexion: { titulo: 'Sin conexión', ilustracion: 'sin-conexion' },
  sesion: { titulo: 'Tu sesión terminó', ilustracion: 'error' },
  permiso: { titulo: 'No tienes acceso a esto', ilustracion: 'error' },
  servidor: { titulo: 'El servicio no responde', ilustracion: 'error' },
  otro: { titulo: 'No se pudo cargar', ilustracion: 'error' },
};

/**
 * Error de una pantalla. Nunca un vacío que miente: si no se pudo leer, se dice, con la
 * causa y Reintentar. Con datos viejos en pantalla, basta `enLinea`.
 */
export function EstadoError({
  error,
  alReintentar,
  enLinea,
}: {
  error: unknown;
  alReintentar?: () => void;
  enLinea?: boolean;
}) {
  const t = useTema();
  const [reintentando, setReintentando] = useState(false);
  const tipo = tipoError(error);
  const info = TEXTO_ERROR[tipo];
  const reintentar = alReintentar
    ? async () => {
        setReintentando(true);
        try {
          await alReintentar();
        } finally {
          setReintentando(false);
        }
      }
    : undefined;
  if (enLinea) {
    return (
      <View
        accessibilityRole="alert"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          padding: 12,
          borderRadius: t.radio.md,
          backgroundColor: t.c.avisoSuave,
        }}
      >
        <Icono
          nombre={tipo === 'sin_conexion' ? 'wifi-slash' : 'warning'}
          tamano={20}
          color={t.c.aviso}
        />
        <View style={{ flex: 1 }}>
          {/* Al lado está Reintentar: basta con la primera frase, lo que pasó. */}
          <Texto rol="apoyo">{/^.*?\.(?= |$)/.exec(aMensaje(error))?.[0] ?? aMensaje(error)}</Texto>
        </View>
        {reintentar ? (
          <Boton
            tamano="sm"
            variante="secundario"
            etiqueta="Reintentar"
            cargando={reintentando}
            alPresionar={reintentar}
          />
        ) : null}
      </View>
    );
  }
  return (
    <View accessibilityRole="alert">
      <EstadoVacio
        ilustracion={info.ilustracion}
        titulo={info.titulo}
        texto={aMensaje(error)}
        accion={
          reintentar
            ? {
                etiqueta: reintentando ? 'Reintentando' : 'Reintentar',
                alPresionar: reintentar,
                icono: 'repeat',
              }
            : undefined
        }
        secundaria={
          tipo === 'sesion'
            ? { etiqueta: 'Entrar de nuevo', alPresionar: () => router.replace('/entrar') }
            : undefined
        }
      />
    </View>
  );
}

/** Banda fija cuando no hay red: lo registrado se guarda y se envía al volver. */
export function BandaSinConexion({ children }: { children: ReactNode }) {
  const t = useTema();
  const ins = useSafeAreaInsets();
  const [sinRed, setSinRed] = useState(false);
  const [alto, setAlto] = useState(0);
  useEffect(() => alCambiarRed((conectado) => setSinRed(!conectado)), []);
  // La banda ya deja libre la barra de estado: la pantalla de debajo no la vuelve a dejar.
  const debajo = useMemo(() => (sinRed ? { ...ins, top: 0 } : ins), [sinRed, ins]);
  return (
    <>
      {sinRed ? (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          onLayout={(x) => setAlto(x.nativeEvent.layout.height)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: 16,
            paddingTop: 8 + ins.top,
            paddingBottom: 8,
            backgroundColor: t.c.tinta,
          }}
        >
          <Icono nombre="wifi-slash" tamano={18} color={t.c.sobreTinta} />
          <Texto rol="nota" tono="sobreTinta">
            Sin internet. Lo que anotes se enviará solo.
          </Texto>
        </View>
      ) : null}
      <AltoBanda.Provider value={sinRed ? alto : 0}>
        <SafeAreaInsetsContext.Provider value={debajo}>{children}</SafeAreaInsetsContext.Provider>
      </AltoBanda.Provider>
    </>
  );
}

// ------------------------------------------------------------------ hoja / panel

/**
 * Formulario o detalle sobre la pantalla: hoja desde abajo en teléfono, panel lateral
 * en tablet y escritorio. Se cierra con el velo, con Escape (web) o con la X.
 */
const hojasAbiertas: object[] = [];

export function Hoja({
  visible,
  alCerrar,
  titulo,
  children,
  pie,
  corta,
}: {
  visible: boolean;
  alCerrar: () => void;
  titulo: string;
  /** Una pregunta o un par de campos: en PC sale en el centro, a su medida, y no como panel. */
  corta?: boolean;
  children: ReactNode;
  pie?: ReactNode;
}) {
  const t = useTema();
  const v = useVentana();
  const ins = useSafeAreaInsets();
  const alCerrarAhora = useRef(alCerrar);
  useEffect(() => {
    alCerrarAhora.current = alCerrar;
  });
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    // Con una hoja encima de otra, Escape cierra solo la de arriba.
    const yo = {};
    hojasAbiertas.push(yo);
    const tecla = (e: KeyboardEvent) =>
      e.key === 'Escape' &&
      hojasAbiertas[hojasAbiertas.length - 1] === yo &&
      alCerrarAhora.current();
    window.addEventListener('keydown', tecla);
    return () => {
      hojasAbiertas.splice(hojasAbiertas.indexOf(yo), 1);
      window.removeEventListener('keydown', tecla);
    };
  }, [visible]);
  const lateral = v.amplia;
  const centrada = lateral && !!corta;
  // En el teléfono la hoja se baja con el dedo desde su cabecera.
  const [baja] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (visible) baja.setValue(0);
  }, [visible, baja]);
  const arrastre = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => g.dy > 6 && g.dy > Math.abs(g.dx),
        onPanResponderMove: (_e, g) => baja.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_e, g) => {
          if (g.dy > 110 || g.vy > 0.8) alCerrar();
          else
            Animated.spring(baja, {
              toValue: 0,
              bounciness: 4,
              useNativeDriver: Platform.OS !== 'web',
            }).start();
        },
      }),
    [baja, alCerrar],
  );
  return (
    <Modal
      visible={visible}
      transparent
      animationType={lateral ? 'fade' : 'slide'}
      onRequestClose={alCerrar}
      statusBarTranslucent
    >
      <View
        style={{
          flex: 1,
          flexDirection: lateral ? 'row' : 'column',
          justifyContent: centrada ? 'center' : 'flex-end',
          alignItems: centrada ? 'center' : undefined,
        }}
      >
        <Pressable
          accessibilityLabel="Cerrar"
          onPress={alCerrar}
          style={{ position: 'absolute', inset: 0, backgroundColor: t.c.velo }}
        />
        <Animated.View
          accessibilityViewIsModal
          style={
            centrada
              ? {
                  width: 460,
                  maxHeight: '86%',
                  backgroundColor: t.c.fondo,
                  borderRadius: t.radio.xl,
                  overflow: 'hidden',
                  boxShadow: t.sombra.hoja,
                }
              : lateral
                ? {
                    width: Math.min(520, v.ancho * 0.9),
                    height: '100%',
                    backgroundColor: t.c.fondo,
                    marginLeft: 'auto',
                    paddingRight: ins.right,
                    boxShadow: t.sombra.hoja,
                  }
                : {
                    maxHeight: '92%',
                    backgroundColor: t.c.fondo,
                    borderTopLeftRadius: t.radio.xl,
                    borderTopRightRadius: t.radio.xl,
                    boxShadow: t.sombra.hoja,
                    transform: [{ translateY: baja }],
                  }
          }
        >
          {lateral ? null : (
            <View
              {...arrastre.panHandlers}
              style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 6 }}
            >
              <View
                style={{
                  width: 40,
                  height: 5,
                  borderRadius: 3,
                  backgroundColor: t.c.controlPresionado,
                }}
              />
            </View>
          )}
          <View
            {...(lateral ? null : arrastre.panHandlers)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: t.esp.lg,
              paddingTop: lateral ? t.esp.xl + ins.top : 0,
              paddingBottom: t.esp.sm,
              gap: 8,
            }}
          >
            <View style={{ flex: 1 }}>
              <Texto rol="encabezado" rolAccesible="header">
                {titulo}
              </Texto>
            </View>
            <BotonIcono icono="x" etiqueta="Cerrar" alPresionar={alCerrar} />
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={centrada ? { flexGrow: 0 } : undefined}
            contentContainerStyle={{
              padding: t.esp.lg,
              gap: t.esp.lg,
              paddingBottom: pie ? t.esp.lg : t.esp.xl + ins.bottom,
            }}
          >
            {children}
          </ScrollView>
          {pie ? (
            <View
              style={{
                padding: t.esp.lg,
                paddingBottom: sobreLaRaya(t.esp.lg, ins.bottom),
                backgroundColor: t.c.superficie,
                boxShadow: t.sombra.flotante,
              }}
            >
              {pie}
            </View>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

// ------------------------------------------------------------------ aviso emergente

type Emergente = {
  id: number;
  texto: string;
  /** Deshacer, o lo que se pueda hacer con el aviso. */
  accion?: { etiqueta: string; alPresionar: () => void | Promise<void> };
  tono: 'normal' | 'error';
};
type OpcionesEmergente = {
  deshacer?: () => void | Promise<void>;
  accion?: { etiqueta: string; alPresionar: () => void | Promise<void> };
  error?: boolean;
};
const ContextoEmergente = createContext<(texto: string, opciones?: OpcionesEmergente) => void>(
  () => {},
);

/** Aviso breve abajo ("Gasto guardado" · Deshacer). Las acciones que borran ofrecen Deshacer en vez de pedir confirmación. */
export function ProveedorEmergente({ children }: { children: ReactNode }) {
  const t = useTema();
  const ins = useSafeAreaInsets();
  const v = useVentana();
  const [actual, setActual] = useState<Emergente | null>(null);
  const [op] = useState(() => new Animated.Value(0));
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mostrar = useCallback(
    (texto: string, o?: OpcionesEmergente) => {
      const accion = o?.deshacer ? { etiqueta: 'Deshacer', alPresionar: o.deshacer } : o?.accion;
      if (temporizador.current) clearTimeout(temporizador.current);
      setActual({
        id: Date.now(),
        texto,
        accion,
        tono: o?.error ? 'error' : 'normal',
      });
      Animated.timing(op, {
        toValue: 1,
        duration: t.movimientoReducido ? 0 : t.mov.medio,
        useNativeDriver: Platform.OS !== 'web',
      }).start();
      temporizador.current = setTimeout(
        () => {
          Animated.timing(op, {
            toValue: 0,
            duration: t.movimientoReducido ? 0 : t.mov.medio,
            useNativeDriver: Platform.OS !== 'web',
          }).start(() => setActual(null));
        },
        o?.accion ? 15_000 : accion ? 6000 : 3500,
      );
    },
    [op, t.mov.medio, t.movimientoReducido],
  );
  return (
    <ContextoEmergente.Provider value={mostrar}>
      {children}
      {actual ? (
        <Animated.View
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          style={{
            position: 'absolute',
            left: v.amplia ? undefined : 16,
            right: 16,
            bottom: (v.amplia ? 24 : 104) + ins.bottom,
            maxWidth: 480,
            opacity: op,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingVertical: 12,
            paddingHorizontal: 16,
            borderRadius: t.radio.md,
            boxShadow: t.sombra.flotante,
            backgroundColor: actual.tono === 'error' ? t.c.peligro : t.c.tinta,
          }}
        >
          <View style={{ flex: 1 }}>
            <Texto rol="apoyo" color={actual.tono === 'error' ? t.c.sobrePeligro : t.c.sobreTinta}>
              {actual.texto}
            </Texto>
          </View>
          {actual.accion ? (
            <Pressable
              accessibilityRole="button"
              onPress={async () => {
                const { accion } = actual;
                setActual(null);
                await accion?.alPresionar();
              }}
              hitSlop={10}
            >
              <Texto
                rol="cuerpoFuerte"
                color={actual.tono === 'error' ? t.c.sobrePeligro : oscuro.primario}
              >
                {actual.accion.etiqueta}
              </Texto>
            </Pressable>
          ) : null}
        </Animated.View>
      ) : null}
    </ContextoEmergente.Provider>
  );
}

export function useEmergente() {
  return useContext(ContextoEmergente);
}
