// Catálogo cerrado de componentes de Koontar. Todas las pantallas se construyen con estos;
// cada uno lee el tema activo, tiene sus estados (presionado, deshabilitado, cargando, error)
// y su accesibilidad. Se ven todos juntos en /sistema.
import { claro, type RolTexto, tactilMinimo, type TonoPanel } from '@koontar/tokens';
import { Image } from 'expo-image';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  useContext,
} from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text as RNText,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { iniciales, juntos, palabraLarga } from '@/lib/nombres';

import { FondoPanel } from './cinta';
import { ContextoCrece, ContextoHolgado, MARCA_COLA, MARCA_CRECE, useCrece } from './crece';
import {
  AVISO_ENTRADA,
  esNumero,
  limpiar,
  llevaMiles,
  ponerCursor,
  TECLADO,
  trasCursor,
  type Reglas,
  type TipoEntrada,
} from './entrada';
import { hapticos } from './hapticos';
import { Icono, tinteDe, type NombreIcono } from './iconos';
import { Aparece, Destello, Tocable, useSuave } from './movimiento';
import { simbolo as simboloDe } from './simbolo';
import { crearEstilos, useTema } from './tema';
import { useVentana } from './ventana';

export { CifraTexto, LineaMontos, Reparto } from './reparto';

// ------------------------------------------------------------------ texto

export type Tono =
  | 'normal'
  | 'suave'
  | 'tenue'
  | 'primario'
  | 'entrada'
  | 'peligro'
  | 'aviso'
  | 'exito'
  | 'sobrePrimario'
  | 'sobreTinta'
  | 'sobreTintaSuave'
  | 'acento';

/** En la web, el navegador reparte las líneas; en Android lo hace `textBreakStrategy`. */
const REPARTO =
  Platform.OS === 'web'
    ? ({
        parejo: { textWrapStyle: 'balance' },
        sinViudas: { textWrapStyle: 'pretty' },
      } as unknown as Record<'parejo' | 'sinViudas', TextStyle>)
    : { parejo: undefined, sinViudas: undefined };

/** Una palabra que no cabe se parte donde manda el idioma ("otorrinolarin-gólogo"). */
const CON_GUION = Platform.OS === 'web' ? ({ hyphens: 'auto' } as unknown as TextStyle) : undefined;

/** El texto ya armado, con cada número pegado a su signo. Con algo que no sea texto, nada. */
function enTexto(hijos: ReactNode): string | undefined {
  if (typeof hijos === 'string') return juntos(hijos);
  const partes = Array.isArray(hijos) ? (hijos as ReactNode[]) : [];
  return partes.length > 0 && partes.every((x) => typeof x === 'string' || typeof x === 'number')
    ? juntos(partes.join(''))
    : undefined;
}

export function Texto({
  children,
  rol = 'cuerpo',
  tono = 'normal',
  color,
  alinear,
  lineas,
  estilo,
  rolAccesible,
  seleccionable,
  equilibrado,
}: {
  children: ReactNode;
  rol?: RolTexto;
  tono?: Tono;
  color?: string;
  alinear?: TextStyle['textAlign'];
  lineas?: number;
  estilo?: StyleProp<TextStyle>;
  rolAccesible?: 'header' | 'text' | 'alert' | 'summary';
  seleccionable?: boolean;
  /** Si ocupa varias líneas, las reparte parejas: ninguna palabra queda sola abajo. */
  equilibrado?: boolean;
}) {
  const t = useTema();
  const colores: Record<Tono, string> = {
    normal: t.c.texto,
    suave: t.c.textoSuave,
    tenue: t.c.textoTenue,
    primario: t.c.primario,
    entrada: t.c.entrada,
    peligro: t.c.peligro,
    aviso: t.c.aviso,
    exito: t.c.exito,
    sobrePrimario: t.c.sobrePrimario,
    sobreTinta: t.c.sobreTinta,
    sobreTintaSuave: t.c.sobreTintaSuave,
    acento: t.c.acento,
  };
  const entero = enTexto(children);
  return (
    <RNText
      numberOfLines={lineas}
      accessibilityRole={rolAccesible}
      selectable={seleccionable}
      textBreakStrategy={equilibrado ? 'balanced' : undefined}
      style={[
        t.texto(rol),
        { color: color ?? colores[tono], textAlign: alinear },
        REPARTO[equilibrado ? 'parejo' : 'sinViudas'],
        entero && palabraLarga(entero) ? CON_GUION : null,
        estilo,
      ]}
    >
      {entero ?? children}
    </RNText>
  );
}

export function Titulo({ children, rol = 'titulo' }: { children: ReactNode; rol?: RolTexto }) {
  return (
    <Texto rol={rol} rolAccesible="header" equilibrado>
      {children}
    </Texto>
  );
}

// ------------------------------------------------------------------ superficies

export function Tarjeta({
  children,
  alPresionar,
  etiqueta,
  estilo,
  relleno = true,
  tono = 'superficie',
  panel = 'base',
  centrada,
}: {
  children: ReactNode;
  alPresionar?: () => void;
  etiqueta?: string;
  estilo?: StyleProp<ViewStyle>;
  relleno?: boolean;
  tono?: 'superficie' | 'tinta' | 'suave';
  /** Con `tinta`: qué versión del fondo dibujado lleva. */
  panel?: TonoPanel;
  /** Con `tinta`: lo escrito va al centro, y el dibujo se apaga ahí. */
  centrada?: boolean;
}) {
  const t = useTema();
  const s = useEstilosBase();
  const crece = useCrece();
  const holgado = useContext(ContextoHolgado);
  const fondo =
    tono === 'tinta'
      ? t.c.paneles[panel][2]
      : tono === 'suave'
        ? t.c.superficieAlt
        : t.c.superficie;
  const base = [
    s.tarjeta,
    {
      backgroundColor: fondo,
      boxShadow:
        tono === 'tinta' ? t.sombra.tinta : tono === 'superficie' ? t.sombra.tarjeta : undefined,
    },
    tono === 'tinta' && { borderRadius: t.radio.xl, overflow: 'hidden' as const },
    relleno && s.tarjetaRelleno,
    relleno && holgado && { paddingHorizontal: t.esp.xl },
    crece && s.tarjetaCrece,
    estilo,
  ];
  const marca = crece ? MARCA_CRECE : null;
  const dibujo = (
    <>
      {tono === 'tinta' ? <FondoPanel tono={panel} centrada={centrada} /> : null}
      {children}
    </>
  );
  // Lo que se estira es la tarjeta, no otra tarjeta que lleve dentro.
  const dentro = crece ? (
    <ContextoCrece.Provider value={null}>{dibujo}</ContextoCrece.Provider>
  ) : (
    dibujo
  );
  if (!alPresionar)
    return (
      <View {...marca} style={base}>
        {dentro}
      </View>
    );
  return (
    <Tocable
      {...marca}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      hundir={0.98}
      onPress={() => {
        hapticos.toque();
        alPresionar();
      }}
      estilo={({ hovered }) => [
        base,
        hovered && tono !== 'tinta' && { boxShadow: t.sombra.flotante },
      ]}
    >
      {dentro}
    </Tocable>
  );
}

/** Grupo con título opcional y contenido en una superficie (listas de filas). */
export function Seccion({
  titulo,
  accion,
  pie,
  children,
  sinCaja,
  guia,
}: {
  titulo?: string;
  /** Un signo de pregunta junto al título: qué es esto y cómo se lee. */
  guia?: Guia;
  accion?: { etiqueta: string; alPresionar: () => void };
  pie?: string;
  children: ReactNode;
  sinCaja?: boolean;
}) {
  const s = useEstilosBase();
  const ayuda = useGuia(guia, titulo ?? '');
  const crece = useCrece();
  return (
    <View {...(crece ? MARCA_CRECE : null)} style={[s.seccion, crece && s.crece]}>
      {titulo || accion ? (
        <View style={s.seccionCabecera}>
          {titulo ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 1 }}>
              <View style={{ flexShrink: 1 }}>
                <Texto rol="subtitulo" rolAccesible="header">
                  {titulo}
                </Texto>
              </View>
              {ayuda.boton}
            </View>
          ) : (
            <View />
          )}
          {accion ? <Enlace etiqueta={accion.etiqueta} alPresionar={accion.alPresionar} /> : null}
        </View>
      ) : null}
      {ayuda.panel}
      {sinCaja ? (
        children
      ) : (
        // La sombra va afuera: con las esquinas recortadas no se vería.
        <View style={[s.seccionSombra, crece && s.crece]}>
          <View style={[s.seccionCaja, crece && s.seccionCajaCrece]}>
            <ContextoCrece.Provider value={crece ? 'fila' : null}>
              {children}
            </ContextoCrece.Provider>
          </View>
        </View>
      )}
      {pie ? (
        <View {...(crece ? MARCA_COLA : null)}>
          <Texto rol="nota" tono="tenue" estilo={s.seccionPie}>
            {pie}
          </Texto>
        </View>
      ) : null}
    </View>
  );
}

export function Divisor({ sangria = 0 }: { sangria?: number }) {
  const t = useTema();
  return <View style={{ height: 1, backgroundColor: t.c.divisor, marginLeft: sangria }} />;
}

// ------------------------------------------------------------------ acciones

/** La acción principal pesa más que las demás: en una pantalla se ve cuál es de un vistazo. */
const PESO_BOTON = {
  primario: 'seminegrita',
  tinta: 'seminegrita',
  peligro: 'seminegrita',
  secundario: 'media',
  borrar: 'media',
  fantasma: 'media',
} as const;

export function Boton({
  etiqueta,
  alPresionar,
  variante = 'primario',
  tamano = 'md',
  icono,
  cargando,
  deshabilitado,
  ancho = false,
  etiquetaAccesible,
  llamado,
}: {
  etiqueta: string;
  alPresionar: () => void;
  variante?: 'primario' | 'secundario' | 'fantasma' | 'peligro' | 'borrar' | 'tinta';
  tamano?: 'sm' | 'md' | 'lg';
  icono?: NombreIcono;
  cargando?: boolean;
  deshabilitado?: boolean;
  ancho?: boolean;
  etiquetaAccesible?: string;
  /** El paso que se quiere que dé: un destello lo cruza cada tanto. Uno por pantalla. */
  llamado?: boolean;
}) {
  const t = useTema();
  const s = useEstilosBase();
  const off = deshabilitado || cargando;
  const [fondo, presionado, texto] = {
    primario: [t.c.accion, t.c.accionPresionada, t.c.sobreAccion],
    // Dentro del panel oscuro: se ve que se toca sin robarle la vista a la cifra.
    tinta: [t.c.tintaLinea, t.c.tintaLinea, t.c.sobreTinta],
    secundario: [t.c.control, t.c.controlPresionado, t.c.texto],
    fantasma: ['transparent', t.c.primarioSuave, t.c.primario],
    peligro: [t.c.peligro, t.c.peligro, t.c.sobrePeligro],
    // Borrar algo que se puede deshacer: en rojo, sin gritar.
    borrar: ['transparent', t.c.peligroSuave, t.c.peligro],
  }[variante];
  const alto = { sm: tactilMinimo, md: 48, lg: 56 }[tamano];
  return (
    <Tocable
      accessibilityRole="button"
      accessibilityLabel={etiquetaAccesible ?? etiqueta}
      aria-disabled={!!off}
      aria-busy={!!cargando}
      disabled={off}
      hitSlop={tamano === 'sm' ? 4 : undefined}
      onPress={() => {
        hapticos.impacto();
        alPresionar();
      }}
      estilo={({ pressed, hovered }) => [
        s.boton,
        {
          minHeight: alto,
          backgroundColor: fondo,
          borderRadius: tamano === 'lg' ? 18 : t.radio.md,
          paddingHorizontal: tamano === 'sm' ? 14 : 20,
          // Un nombre largo baja a dos líneas: que no toque los bordes.
          paddingVertical: 8,
        },
        ancho ? s.botonAncho : s.botonAjustado,
        (pressed || hovered) && { backgroundColor: presionado },
        off && s.deshabilitado,
        llamado && !off && { overflow: 'hidden' as const },
      ]}
    >
      {llamado && !off ? (
        <Destello
          cada={4800}
          fuerza={variante === 'primario' && t.esquema === 'oscuro' ? 0.75 : 0.28}
        />
      ) : null}
      {cargando ? (
        <ActivityIndicator color={texto} />
      ) : (
        <View style={s.fila}>
          {icono ? (
            <Icono nombre={icono} tamano={tamano === 'sm' ? 18 : 20} color={texto} peso="bold" />
          ) : null}
          <Texto
            rol={tamano === 'sm' ? 'etiqueta' : 'cuerpoFuerte'}
            color={texto}
            alinear="center"
            equilibrado
            estilo={[s.botonTexto, { fontFamily: t.fuente(PESO_BOTON[variante]) }]}
          >
            {etiqueta}
          </Texto>
        </View>
      )}
    </Tocable>
  );
}

export function BotonIcono({
  icono,
  etiqueta,
  alPresionar,
  tamano = tactilMinimo,
  tono = 'normal',
  activo,
  relieve,
  punto,
}: {
  icono: NombreIcono;
  etiqueta: string;
  alPresionar: () => void;
  tamano?: number;
  tono?: 'normal' | 'primario' | 'suave' | 'peligro';
  activo?: boolean;
  /** Botón redondo con superficie propia: el de volver y los de la cabecera. */
  relieve?: boolean;
  /** Hay algo nuevo detrás: un punto en la esquina. */
  punto?: boolean;
}) {
  const t = useTema();
  const color = {
    normal: t.c.texto,
    primario: t.c.primario,
    suave: t.c.textoSuave,
    peligro: t.c.peligro,
  }[tono];
  return (
    <Tocable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      aria-selected={activo}
      hitSlop={6}
      hundir={0.9}
      onPress={() => {
        hapticos.toque();
        alPresionar();
      }}
      estilo={({ hovered, pressed }) => [
        {
          width: tamano,
          height: tamano,
          borderRadius: tamano / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: activo
            ? t.c.primarioSuave
            : relieve
              ? t.c.elevada
              : hovered || pressed
                ? t.c.superficieAlt
                : 'transparent',
        },
        relieve && { boxShadow: t.sombra.tarjeta },
      ]}
    >
      <Icono
        nombre={icono}
        tamano={Math.round(tamano * 0.5)}
        color={activo ? t.c.primario : color}
      />
      {punto ? (
        <View
          style={{
            position: 'absolute',
            top: tamano * 0.2,
            right: tamano * 0.22,
            width: 11,
            height: 11,
            borderRadius: 6,
            borderWidth: 2,
            borderColor: relieve ? t.c.elevada : t.c.fondo,
            backgroundColor: t.c.peligro,
          }}
        />
      ) : null}
    </Tocable>
  );
}

export function Enlace({
  etiqueta,
  alPresionar,
  icono,
}: {
  etiqueta: string;
  alPresionar: () => void;
  icono?: NombreIcono;
}) {
  const t = useTema();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={alPresionar}
      hitSlop={10}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: tactilMinimo },
        // La zona que se toca crece; el sitio que ocupa, no.
        { marginVertical: -6 },
        pressed && { opacity: 0.6 },
      ]}
    >
      <Texto rol="etiqueta" tono="primario">
        {etiqueta}
      </Texto>
      {icono ? <Icono nombre={icono} tamano={16} color={t.c.primario} /> : null}
    </Pressable>
  );
}

// ------------------------------------------------------------------ filas

/**
 * El icono en su ficha: el color de su familia, con luz arriba. El mismo icono lleva siempre el
 * mismo color, en la fila, en la barra y en la cuadrícula.
 */
export function FichaIcono({
  nombre,
  tamano = 42,
  tono,
}: {
  nombre: NombreIcono | string;
  tamano?: number;
  /** Para lo que avisa o borra; si no, manda el color del icono. */
  tono?: 'peligro' | 'aviso' | 'exito' | 'primario';
}) {
  const t = useTema();
  const tinte = tinteDe(nombre);
  const [fondo, color] = tono
    ? {
        peligro: [t.c.peligroSuave, t.c.peligro],
        aviso: [t.c.avisoSuave, t.c.aviso],
        exito: [t.c.exitoSuave, t.c.exito],
        primario: [t.c.primarioSuave, t.c.primario],
      }[tono]
    : tinte
      ? t.c.tintes[tinte]
      : [t.c.superficieAlt, t.c.texto];
  return (
    <View
      style={{
        width: tamano,
        height: tamano,
        borderRadius: Math.round(tamano * 0.33),
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: fondo,
        boxShadow: t.sombra.ficha,
        backgroundImage: LUZ_FICHA[t.esquema],
      }}
    >
      <Icono nombre={nombre} tamano={Math.round(tamano * 0.56)} color={color!} />
    </View>
  );
}

const LUZ_FICHA = {
  claro: 'linear-gradient(160deg, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0) 60%)',
  oscuro: 'linear-gradient(160deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0) 60%)',
};

/** Fila de lista: icono en su ficha, título, segunda línea y valor. */
export function Fila({
  titulo,
  subtitulo,
  icono,
  inicio,
  valor,
  valorSub,
  alPresionar,
  flecha,
  etiquetaAccesible,
  destructiva,
  seleccionada,
  fin,
  finTocable,
  lineas,
  unaLinea,
}: {
  titulo: string;
  subtitulo?: string;
  icono?: NombreIcono | string;
  inicio?: ReactNode;
  valor?: ReactNode;
  valorSub?: string;
  alPresionar?: () => void;
  flecha?: boolean;
  etiquetaAccesible?: string;
  destructiva?: boolean;
  seleccionada?: boolean;
  fin?: ReactNode;
  /** El final es un botón o un interruptor: va al lado de la fila, no dentro. */
  finTocable?: boolean;
  /** Cuántas líneas puede usar cada texto. Dos, o tres si comparte la fila con un monto. */
  lineas?: number;
  /** Un nombre que se reconoce aunque se corte (un comercio): la lista queda pareja. */
  unaLinea?: boolean;
}) {
  const t = useTema();
  const s = useEstilosBase();
  // Un botón dentro de una fila que también se toca serían dos botones anidados: inválido en
  // la web y confuso para un lector de pantalla. Entonces el final queda al lado, no dentro.
  // Con letra grande en un teléfono, el icono le deja su sitio al nombre.
  const v = useVentana();
  const sinIcono = !v.amplia && t.escalaLetra > 1.15 && valor !== undefined;
  const finFuera = !!alPresionar && !!fin && !!finTocable;
  const crece = useCrece('fila') && s.crece;
  // En el teléfono, un poco más juntas: caben más en pantalla y siguen siendo fáciles de tocar.
  const junta = v.amplia ? undefined : { minHeight: 56, paddingVertical: 7 };
  // Si no cabe, el nombre baja a otra línea; a la tercera, puntos: una fila no crece con lo que
  // escriba la persona. Con letra grande hacen falta más líneas para decir lo mismo.
  const deMas = t.escalaLetra > 1 ? 2 : 0;
  const maxLineas = (lineas ?? (valor === undefined ? 2 : 3)) + deMas;
  // Con un monto de millones en un teléfono estrecho, el monto baja antes que partir una palabra.
  // Una palabra larguísima (la referencia de un banco) sí se parte: no cabría ni sola.
  const cabeEntera = `${titulo} ${subtitulo ?? ''}`.split(/\s+/).every((x) => x.length < 16);
  const corta = !!unaLinea && t.escalaLetra <= 1;
  const palabraEntera = corta
    ? { minWidth: 120 }
    : Platform.OS === 'web' && valor !== undefined && cabeEntera
      ? { minWidth: 'min-content' as never }
      : undefined;
  const contenido = (
    <>
      {inicio ??
        (icono && !sinIcono ? (
          <FichaIcono nombre={icono} tono={destructiva ? 'peligro' : undefined} />
        ) : null)}
      <View style={s.filaCuerpo}>
        <View style={[s.filaTexto, palabraEntera]}>
          <Texto
            rol="cuerpo"
            tono={destructiva ? 'peligro' : 'normal'}
            lineas={corta ? 1 : (lineas ?? 2) + deMas}
          >
            {titulo}
          </Texto>
          {subtitulo ? (
            <Texto rol="nota" tono="tenue" lineas={corta ? 2 : maxLineas}>
              {subtitulo}
            </Texto>
          ) : null}
        </View>
        {valor !== undefined ? (
          <View style={s.filaValor}>
            {typeof valor === 'string' ? <Texto rol="cifra">{valor}</Texto> : valor}
            {valorSub ? (
              <Texto rol="nota" tono="tenue">
                {valorSub}
              </Texto>
            ) : null}
          </View>
        ) : null}
      </View>
      {finFuera || !fin ? null : <View style={{ justifyContent: 'center' }}>{fin}</View>}
      {/* En el teléfono, con un monto al lado, ese ancho le hace más falta al nombre. */}
      {flecha || (alPresionar && flecha !== false && (v.amplia || valor === undefined)) ? (
        <Icono nombre="caret-right" tamano={16} color={t.c.textoTenue} peso="bold" />
      ) : null}
    </>
  );
  if (!alPresionar) {
    return (
      <View
        style={[s.filaBase, junta, crece, seleccionada && { backgroundColor: t.c.primarioSuave }]}
      >
        {contenido}
      </View>
    );
  }
  const tocable = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiquetaAccesible ?? [titulo, subtitulo].filter(Boolean).join(', ')}
      aria-selected={seleccionada}
      onPress={() => {
        hapticos.toque();
        alPresionar();
      }}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        s.filaBase,
        junta,
        crece,
        finFuera && { flex: 1, paddingRight: 0 },
        !finFuera && seleccionada && { backgroundColor: t.c.primarioSuave },
        hovered && !seleccionada && { backgroundColor: t.c.superficieAlt },
        pressed && { backgroundColor: t.c.superficieAlt },
      ]}
    >
      {contenido}
    </Pressable>
  );
  if (!finFuera) return tocable;
  return (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'center', paddingRight: t.esp.lg, gap: t.esp.sm },
        crece,
        seleccionada && { backgroundColor: t.c.primarioSuave },
      ]}
    >
      {tocable}
      <View style={{ justifyContent: 'center' }}>{fin}</View>
    </View>
  );
}

export function FilaInterruptor({
  titulo,
  subtitulo,
  valor,
  alCambiar,
  icono,
  deshabilitado,
  guia,
}: {
  titulo: string;
  subtitulo?: string;
  guia?: Guia;
  valor: boolean;
  alCambiar: (v: boolean) => void;
  icono?: NombreIcono;
  deshabilitado?: boolean;
}) {
  const t = useTema();
  const ayuda = useGuia(guia, titulo);
  const fila = (
    <Fila
      titulo={titulo}
      subtitulo={subtitulo}
      icono={icono}
      flecha={false}
      finTocable
      alPresionar={
        deshabilitado
          ? undefined
          : () => {
              hapticos.toque();
              alCambiar(!valor);
            }
      }
      fin={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.xs }}>
          {ayuda.boton}
          <Switch
            value={valor}
            disabled={deshabilitado}
            onValueChange={(v) => {
              hapticos.toque();
              alCambiar(v);
            }}
            accessibilityLabel={titulo}
            trackColor={{ true: t.c.primario, false: t.c.bordeFuerte }}
            // Blanco en los dos temas, como en el teléfono. La web lo pinta de verde si no se dice.
            thumbColor={Platform.OS === 'ios' ? undefined : claro.superficie}
            {...(Platform.OS === 'web' ? { activeThumbColor: claro.superficie } : null)}
          />
        </View>
      }
    />
  );
  if (!ayuda.panel) return fila;
  return (
    <View>
      {fila}
      <View style={{ paddingHorizontal: t.esp.lg, paddingBottom: t.esp.md }}>{ayuda.panel}</View>
    </View>
  );
}

// ------------------------------------------------------------------ campos

/** Lo que hay que saber para llenar un campo: una frase y un ejemplo que se entiende solo. */
export type Guia = {
  texto?: string;
  ejemplo?: string;
  /** Cuando se elige entre varias cosas: qué es cada una. */
  puntos?: readonly (readonly [nombre: string, dice: string])[];
};

export type Exigencia = {
  /** Sin esto no se guarda: se marca hasta que esté lleno. */
  obligatorio?: boolean;
  /** Se puede dejar vacío. También se reconoce si la etiqueta termina en "(opcional)". */
  opcional?: boolean;
  /** Explicación con ejemplo: sale al tocar el signo de pregunta, aquí mismo. */
  guia?: Guia;
};

const OPCIONAL = /\s*\(?,?\s*opcional\)$/;
/** "Límite (%, opcional)" es "Límite (%)" y es opcional. */
function sinOpcional(etiqueta: string): [string, boolean] {
  if (!OPCIONAL.test(etiqueta)) return [etiqueta, false];
  const x = etiqueta.replace(OPCIONAL, '');
  return [x.includes('(') && !x.includes(')') ? `${x})` : x, true];
}

/** El signo de pregunta de algo y lo que abre. Cada quien los pone donde le quedan bien. */
export function useGuia(guia: Guia | undefined, nombre: string, color?: string) {
  const t = useTema();
  const [abierta, setAbierta] = useState(false);
  if (!guia) return { boton: null, panel: null };
  return {
    boton: (
      <Tocable
        accessibilityRole="button"
        accessibilityLabel={`Ayuda sobre ${nombre}`}
        aria-expanded={abierta}
        hitSlop={8}
        hundir={0.86}
        onPress={() => {
          hapticos.toque();
          setAbierta(!abierta);
        }}
        estilo={{
          width: 32,
          height: 32,
          marginVertical: -6,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icono
          nombre={abierta ? 'x' : 'ayuda'}
          tamano={abierta ? 15 : 17}
          color={color ?? t.c.textoTenue}
        />
      </Tocable>
    ),
    panel: abierta ? <PanelGuia guia={guia} /> : null,
  };
}

/**
 * El nombre de un campo o de un grupo de opciones, con lo que ayuda a llenarlo: si hace falta o
 * no y, detrás del signo de pregunta, qué es y un ejemplo.
 */
export function Etiqueta({
  children,
  obligatorio,
  opcional,
  listo,
  guia,
  apartado,
}: Exigencia & {
  children: string;
  listo?: boolean;
  /** Encabeza un apartado dentro de una tarjeta, no un campo. */
  apartado?: boolean;
}) {
  const [nombre, dice] = sinOpcional(children);
  const ayuda = useGuia(guia, nombre);
  const puede = opcional || dice;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 24 }}>
        <View style={{ flexShrink: 1 }}>
          <Texto rol={apartado ? 'cuerpoFuerte' : 'etiqueta'} tono={apartado ? 'normal' : 'suave'}>
            {nombre}
          </Texto>
        </View>
        {ayuda.boton}
        <View style={{ flex: 1 }} />
        {puede ? (
          <Texto rol="nota" tono="tenue">
            Opcional
          </Texto>
        ) : obligatorio && !listo ? (
          <Texto rol="nota" tono="aviso">
            Obligatorio
          </Texto>
        ) : null}
      </View>
      {ayuda.panel}
    </View>
  );
}

/** Lo obligatorio ya está puesto. Va dentro del campo, al final, y no quita sitio a lo escrito. */
function Hecho() {
  const t = useTema();
  return (
    <Aparece sube={4}>
      <Icono nombre="check" tamano={18} color={t.c.exito} />
    </Aparece>
  );
}
/** Con menos ancho que este, lo escrito necesita todo el campo y el visto no sale. */
const CABE_VISTO = 132;
/** Con menos que esto, la cuenta de letras ("48/60") taparía lo que se escribe. */
const CABE_CUENTA = 190;

function PanelGuia({ guia }: { guia: Guia }) {
  const t = useTema();
  return (
    <Aparece>
      <View
        accessibilityLiveRegion="polite"
        style={{
          flexDirection: 'row',
          gap: 12,
          padding: 14,
          borderRadius: t.radio.md,
          backgroundColor: t.c.primarioSuave,
        }}
      >
        <Icono nombre="lightbulb" tamano={24} color={t.c.primario} />
        <View style={{ flex: 1, gap: 6 }}>
          {guia.texto ? <Texto rol="apoyo">{guia.texto}</Texto> : null}
          {guia.puntos?.map(([nombre, dice]) => (
            <Texto key={nombre} rol="apoyo">
              <RNText style={{ fontFamily: t.fuente('seminegrita') }}>{`${nombre}: `}</RNText>
              {dice}
            </Texto>
          ))}
          {guia.ejemplo ? (
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Texto rol="nota" tono="suave">
                Ejemplo:
              </Texto>
              <View style={{ flex: 1 }}>
                <Texto rol="nota" estilo={{ fontFamily: t.fuente('seminegrita') }}>
                  {guia.ejemplo}
                </Texto>
              </View>
            </View>
          ) : null}
        </View>
      </View>
    </Aparece>
  );
}

/** "300000.00" se ve "300,000" y "1500.5" se ve "1,500.5" mientras se escribe. */
function conMiles(texto: string, reposo: boolean): string {
  const m = /^(-?)(\d*)(\.\d*)?$/.exec(texto.replace(/,/g, ''));
  if (!m) return texto;
  const fin = reposo && m[3] && /^\.0*$/.test(m[3]) ? '' : (m[3] ?? '');
  return `${m[1]}${m[2]!.replace(/\B(?=(\d{3})+$)/g, ',')}${fin}`;
}
export function Campo({
  etiqueta,
  ayuda,
  error,
  icono,
  sufijo,
  sinEtiqueta,
  obligatorio,
  opcional,
  guia,
  moneda,
  tipo: tipoDicho,
  maximo,
  conSigno,
  ...props
}: TextInputProps &
  Exigencia & {
    etiqueta: string;
    /** El nombre solo se dice al lector de pantalla: el campo ya se explica (Buscar). */
    sinEtiqueta?: boolean;
    ayuda?: string;
    error?: string;
    icono?: NombreIcono;
    sufijo?: ReactNode;
    /** Es dinero: pone el símbolo delante y separa los miles mientras se escribe. */
    moneda?: string;
    /** Qué se puede escribir. Con `moneda` es dinero; sin nada, cualquier cosa. */
    tipo?: TipoEntrada;
  } & Reglas) {
  const t = useTema();
  const s = useEstilosBase();
  const [foco, setFoco] = useState(false);
  const [ancho, setAncho] = useState(0);
  const tipo = tipoDicho ?? (moneda ? 'dinero' : undefined);
  // Lo último que se intentó escribir no iba: se dice por qué, y al seguir escribiendo se quita.
  const [rechazo, setRechazo] = useState(false);
  // Un acento a medio escribir (´ y luego a) no se toca hasta que esté completo.
  const componiendo = useRef(false);
  const [nombre] = sinOpcional(etiqueta);
  const caja = useRef<ComponentRef<typeof TextInput>>(null);
  const cola = useRef<number | null>(null);
  const valor = props.value ?? '';
  const visto = tipo && llevaMiles(tipo) ? conMiles(valor, !foco) : props.value;
  const listo = !error && valor.trim() !== '';
  // Cuánto falta para el límite solo se dice al acercarse: antes estorba, y de golpe asusta.
  const tope = (tipo && esNumero(tipo)) || sinEtiqueta ? 0 : (props.maxLength ?? 0);
  const quedan =
    foco && tope >= 20 && tope - valor.length <= Math.min(50, tope / 4)
      ? Math.max(0, tope - valor.length)
      : null;
  const poner = (x: string) => {
    if (!tipo || (!esNumero(tipo) && componiendo.current)) return props.onChangeText?.(x);
    const { valor: limpio, quitado } = limpiar(tipo, x, { maximo, conSigno }, valor);
    if (quitado !== rechazo) setRechazo(quitado);
    props.onChangeText?.(limpio);
  };
  // Al poner las comas o quitar lo que no va, el cursor se queda donde iba contando desde el final.
  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || cola.current === null || !visto) return;
    ponerCursor(caja.current as unknown as HTMLInputElement | null, visto.length - cola.current);
    cola.current = null;
  }, [visto]);
  return (
    <View style={s.campo}>
      {sinEtiqueta ? null : (
        <Etiqueta obligatorio={obligatorio} opcional={opcional} guia={guia} listo={listo}>
          {etiqueta}
        </Etiqueta>
      )}
      <View
        onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
        style={[
          s.campoCaja,
          {
            borderColor: error ? t.c.peligro : foco ? t.c.foco : t.c.bordeFuerte,
            borderWidth: foco ? 2 : 1,
            // El borde crece hacia adentro: lo escrito no se mueve al enfocar.
            paddingHorizontal: foco ? 15 : 16,
          },
        ]}
      >
        {icono ? <Icono nombre={icono} tamano={20} color={t.c.textoTenue} /> : null}
        {moneda ? (
          <Texto rol="cuerpoFuerte" tono={valor ? 'suave' : 'tenue'}>
            {simboloDe(moneda)}
          </Texto>
        ) : null}
        <TextInput
          ref={caja}
          accessibilityLabel={
            nombre +
            (obligatorio ? ', obligatorio' : opcional || nombre !== etiqueta ? ', opcional' : '')
          }
          accessibilityHint={ayuda}
          placeholderTextColor={t.c.textoTenue}
          {...(tipo ? TECLADO[tipo] : null)}
          {...(conSigno ? { keyboardType: 'numbers-and-punctuation' as const } : null)}
          {...props}
          value={visto}
          onChange={(e) => {
            componiendo.current = !!(e.nativeEvent as { isComposing?: boolean }).isComposing;
            props.onChange?.(e);
          }}
          onChangeText={(x) => {
            if (tipo && Platform.OS === 'web') {
              cola.current = trasCursor(caja.current as unknown as HTMLInputElement | null, x);
            }
            poner(x);
          }}
          onFocus={(e) => {
            setFoco(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFoco(false);
            setRechazo(false);
            // Lo que quedó de un acento sin terminar.
            if (componiendo.current) {
              componiendo.current = false;
              poner(valor);
            }
            props.onBlur?.(e);
          }}
          style={[
            s.campoInput,
            t.texto('cuerpo'),
            { color: t.c.texto },
            moneda ? { fontFamily: t.fuente('seminegrita') } : null,
            props.style,
          ]}
        />
        {sufijo}
        {quedan !== null && (props.multiline || ancho >= CABE_CUENTA) ? (
          <View accessibilityLiveRegion="polite" accessibilityLabel={`Quedan ${quedan} letras`}>
            <Texto rol="nota" tono={quedan === 0 ? 'aviso' : 'tenue'}>
              {`${valor.length}/${props.maxLength}`}
            </Texto>
          </View>
        ) : null}
        {obligatorio && (quedan === null || ancho < CABE_CUENTA) && listo && ancho >= CABE_VISTO ? (
          <Hecho />
        ) : null}
      </View>
      <PieCampo
        error={error}
        ayuda={rechazo && tipo ? AVISO_ENTRADA[tipo] : ayuda}
        aviso={rechazo && !!tipo}
      />
    </View>
  );
}

export function PieCampo({
  error,
  ayuda,
  aviso,
}: {
  error?: string;
  ayuda?: string;
  /** Lo que se acaba de escribir no iba: se lee en voz alta y se ve más. */
  aviso?: boolean;
}) {
  const t = useTema();
  const s = useEstilosBase();
  if (error)
    return (
      <View style={s.fila} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <Icono nombre="warning-circle" tamano={16} color={t.c.peligro} />
        <View style={{ flexShrink: 1 }}>
          <Texto rol="nota" tono="peligro">
            {error}
          </Texto>
        </View>
      </View>
    );
  return ayuda ? (
    <View accessibilityLiveRegion={aviso ? 'polite' : 'none'}>
      <Texto rol="nota" tono={aviso ? 'aviso' : 'tenue'}>
        {ayuda}
      </Texto>
    </View>
  ) : null;
}

let estiloFechaListo = false;
/** Quita el icono propio del navegador: el campo ya muestra el suyo y abre el calendario. */
function estiloFechaWeb() {
  if (estiloFechaListo || typeof document === 'undefined') return;
  estiloFechaListo = true;
  const st = document.createElement('style');
  st.textContent =
    '.kt-fecha::-webkit-calendar-picker-indicator{display:none}' +
    '.kt-fecha::-webkit-date-and-time-value{text-align:left}';
  document.head.appendChild(st);
}

/**
 * Campo de fecha. En la web abre el calendario del navegador (en el teléfono, la rueda o el
 * calendario del sistema), así nadie tiene que escribir la fecha en un formato técnico. El
 * valor entra y sale siempre como AAAA-MM-DD.
 */
export function CampoFecha({
  etiqueta,
  value,
  onChangeText,
  error,
  ayuda,
  min,
  max,
  placeholder,
  obligatorio,
  opcional,
  guia,
}: Exigencia & {
  etiqueta: string;
  value: string;
  onChangeText: (iso: string) => void;
  error?: string;
  ayuda?: string;
  min?: string;
  max?: string;
  placeholder?: string;
}) {
  const t = useTema();
  const s = useEstilosBase();
  const [foco, setFoco] = useState(false);
  const [ancho, setAncho] = useState(0);
  const refFecha = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    estiloFechaWeb();
  }, []);
  if (Platform.OS !== 'web') {
    return (
      <Campo
        etiqueta={etiqueta}
        value={value}
        onChangeText={(x) => onChangeText(x.trim())}
        maxLength={10}
        placeholder={placeholder ?? 'AAAA-MM-DD'}
        error={error}
        ayuda={ayuda}
        obligatorio={obligatorio}
        opcional={opcional}
        guia={guia}
      />
    );
  }
  const letra = t.texto('cuerpo');
  const input = (
    <input
      type="date"
      className="kt-fecha"
      ref={refFecha}
      value={value}
      min={min}
      max={max}
      aria-label={sinOpcional(etiqueta)[0]}
      aria-invalid={error ? true : undefined}
      onChange={(e) => onChangeText(e.target.value)}
      onFocus={() => setFoco(true)}
      onBlur={() => setFoco(false)}
      style={{
        flex: 1,
        height: 48,
        padding: 0,
        margin: 0,
        border: 'none',
        outline: 'none',
        background: 'transparent',
        // Vacía no se muestra el "mm/dd/aaaa" del navegador, sino una invitación en español.
        color: value || foco ? t.c.texto : 'transparent',
        fontFamily: letra.fontFamily,
        fontSize: letra.fontSize,
        lineHeight: letra.lineHeight ? `${letra.lineHeight}px` : undefined,
        colorScheme: t.esquema === 'oscuro' ? 'dark' : 'light',
        width: '100%',
        minWidth: 0,
      }}
    />
  );
  return (
    <View style={s.campo}>
      <Etiqueta
        obligatorio={obligatorio}
        opcional={opcional}
        guia={guia}
        listo={!error && value !== ''}
      >
        {etiqueta}
      </Etiqueta>
      <Pressable
        accessible={false}
        onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
        onPress={() => {
          try {
            refFecha.current?.showPicker?.();
          } catch {
            refFecha.current?.focus();
          }
        }}
        style={[
          s.campoCaja,
          {
            borderColor: error ? t.c.peligro : foco ? t.c.foco : t.c.bordeFuerte,
            borderWidth: foco ? 2 : 1,
            // El borde crece hacia adentro: lo escrito no se mueve al enfocar.
            paddingHorizontal: foco ? 15 : 16,
          },
        ]}
      >
        <Icono nombre="calendar" tamano={20} color={t.c.textoTenue} />
        {!value && !foco ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: 44 }}>
            <Texto tono="tenue">{placeholder ?? 'Elegir fecha'}</Texto>
          </View>
        ) : null}
        {input}
        {obligatorio && !error && value !== '' && ancho >= CABE_VISTO + 40 ? <Hecho /> : null}
      </Pressable>
      <PieCampo error={error} ayuda={ayuda} />
    </View>
  );
}

/** Mensaje de error de un formulario o de una acción. */
export function MensajeError({ children }: { children?: ReactNode }) {
  const t = useTema();
  if (!children) return null;
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        gap: 8,
        alignItems: 'flex-start',
        padding: 12,
        borderRadius: t.radio.md,
        backgroundColor: t.c.peligroSuave,
      }}
    >
      <Icono nombre="warning-circle" tamano={20} color={t.c.peligro} />
      <View style={{ flex: 1 }}>
        <Texto rol="apoyo" tono="peligro">
          {children}
        </Texto>
      </View>
    </View>
  );
}

/** Aviso en línea: información, aviso o éxito. Nunca un color solo: siempre texto. */
export function Aviso({
  tono = 'info',
  titulo,
  children,
  accion,
}: {
  tono?: 'info' | 'aviso' | 'exito' | 'peligro';
  titulo?: string;
  children?: ReactNode;
  accion?: { etiqueta: string; alPresionar: () => void };
}) {
  const t = useTema();
  const [fondo, color, icono] = {
    info: [t.c.primarioSuave, t.c.primario, 'info'],
    aviso: [t.c.avisoSuave, t.c.aviso, 'warning'],
    exito: [t.c.exitoSuave, t.c.exito, 'check-circle'],
    peligro: [t.c.peligroSuave, t.c.peligro, 'warning-circle'],
  }[tono] as [string, string, NombreIcono];
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 12,
        padding: 14,
        borderRadius: t.radio.lg,
        backgroundColor: fondo,
      }}
    >
      <Icono nombre={icono} tamano={22} color={color} />
      <View style={{ flex: 1, gap: 4 }}>
        {titulo ? (
          <Texto rol="cuerpoFuerte" color={tono === 'info' ? t.c.texto : color}>
            {titulo}
          </Texto>
        ) : null}
        {children ? (
          <Texto rol="apoyo" tono="suave">
            {children}
          </Texto>
        ) : null}
        {accion ? <Enlace etiqueta={accion.etiqueta} alPresionar={accion.alPresionar} /> : null}
      </View>
    </View>
  );
}

// ------------------------------------------------------------------ selección

/** Control segmentado: grupo de opciones, una activa. Se desplaza si no cabe; nunca corta el texto. */
export function Segmentado<T extends string>({
  opciones,
  valor,
  alCambiar,
  etiqueta,
  ancho,
}: {
  opciones: readonly { valor: T; etiqueta: string; icono?: NombreIcono }[];
  valor: T;
  alCambiar: (v: T) => void;
  etiqueta: string;
  ancho?: boolean;
}) {
  const t = useTema();
  const [cajas, setCajas] = useState<Record<string, { x: number; w: number }>>({});
  const elegida = cajas[valor];
  const [sitio, setSitio] = useState(0);
  // Con letra grande baja un poco antes que dejar una opción fuera de la vista.
  const letra = Number(t.texto('etiqueta').fontSize);
  const llena = opciones.reduce((n, o) => n + 14 + (o.icono ? 24 : 0), 8);
  const letras = opciones.reduce((n, o) => n + o.etiqueta.length, 0);
  const cabe = sitio > 0 ? (sitio - llena) / (letras * 0.53) : letra;
  const tam = ancho && t.escalaLetra > 1 ? Math.max(15, Math.min(letra, cabe)) : letra;
  const contenido = (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={etiqueta}
      style={{
        flexDirection: 'row',
        backgroundColor: t.c.control,
        borderRadius: t.radio.md,
        padding: 4,
        gap: 2,
        // Llena la fila si cabe; con letra grande o en un teléfono estrecho, se desplaza.
        flexGrow: ancho ? 1 : 0,
      }}
    >
      {elegida ? <Ficha x={elegida.x} w={elegida.w} /> : null}
      {opciones.map((o) => {
        const activo = o.valor === valor;
        return (
          <Pressable
            key={o.valor}
            onLayout={(e) => {
              const { x, width: w } = e.nativeEvent.layout;
              setCajas((c) =>
                c[o.valor]?.x === x && c[o.valor]?.w === w ? c : { ...c, [o.valor]: { x, w } },
              );
            }}
            accessibilityRole="radio"
            aria-checked={activo}
            accessibilityLabel={o.etiqueta}
            onPress={() => {
              hapticos.toque();
              alCambiar(o.valor);
            }}
            style={{
              flexGrow: ancho ? 1 : 0,
              minHeight: tactilMinimo,
              paddingHorizontal: ancho ? 6 : 16,
              borderRadius: t.radio.md - 4,
              alignItems: 'center',
              justifyContent: 'center',
              flexDirection: 'row',
              gap: 6,
              // Hasta medir, la opción lleva su propio fondo; después, la ficha que se desliza.
              backgroundColor: activo && !elegida ? t.c.controlActivo : 'transparent',
            }}
          >
            {o.icono ? (
              <Icono nombre={o.icono} tamano={18} color={activo ? t.c.texto : t.c.textoSuave} />
            ) : null}
            <Texto
              rol="etiqueta"
              tono={activo ? 'normal' : 'suave'}
              lineas={1}
              estilo={{ fontFamily: t.fuente(activo ? 'seminegrita' : 'normal'), fontSize: tam }}
            >
              {o.etiqueta}
            </Texto>
          </Pressable>
        );
      })}
    </View>
  );
  // Fila desplazable que no crece en alto: en web, un ScrollView horizontal dentro de una
  // columna se estiraba hacia abajo y deformaba los botones.
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      onLayout={(e) => setSitio(e.nativeEvent.layout.width)}
      style={{ flexGrow: 0, flexShrink: 0 }}
      contentContainerStyle={{ flexGrow: ancho ? 1 : 0, alignItems: 'flex-start' }}
    >
      {contenido}
    </ScrollView>
  );
}

/** La ficha del control: viaja de una opción a otra en vez de saltar. */
function Ficha({ x, w }: { x: number; w: number }) {
  const t = useTema();
  const izq = useSuave(x);
  const ancho = useSuave(w);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 4,
        bottom: 4,
        left: izq,
        width: ancho,
        borderRadius: t.radio.md - 4,
        backgroundColor: t.c.controlActivo,
        boxShadow: t.sombra.control,
      }}
    />
  );
}

/** Las flechas y en qué página vas. */
export function Pasador({
  pagina,
  paginas,
  que,
  lectura,
  hayMas,
  alIr,
}: {
  pagina: number;
  paginas: number;
  /** Qué se pasa: "categorías". */
  que: string;
  /** Lo que se lee entre las flechas; si no, "1 de 3". */
  lectura?: string;
  /** Quedan más que todavía no se han pedido. */
  hayMas?: boolean;
  alIr: (p: number) => void;
}) {
  const t = useTema();
  if (paginas < 2 && !hayMas) return null;
  const flecha = (hacia: -1 | 1) => {
    const fin = hacia < 0 ? pagina === 0 : pagina >= paginas - 1 && !hayMas;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${hacia < 0 ? 'Anteriores' : 'Siguientes'} ${que}`}
        // Sigue alcanzable con el teclado aunque no haya a dónde ir, para que el foco no se pierda:
        // en la web va a mano, porque Pressable lo quita si no está deshabilitado de verdad.
        ref={(n) => {
          if (Platform.OS === 'web')
            (n as unknown as HTMLElement | null)?.setAttribute('aria-disabled', String(fin));
        }}
        accessibilityState={{ disabled: fin }}
        hitSlop={6}
        onPress={() => {
          if (fin) return;
          hapticos.toque();
          alIr(pagina + hacia);
        }}
        style={({ hovered, pressed }: { pressed: boolean; hovered?: boolean }) => ({
          width: 36,
          height: 36,
          borderRadius: 18,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: fin ? 0.4 : 1,
          backgroundColor: !fin && (hovered || pressed) ? t.c.superficieAlt : t.c.control,
        })}
      >
        <Icono
          nombre={hacia < 0 ? 'caret-left' : 'caret-right'}
          tamano={16}
          color={t.c.texto}
          peso="bold"
        />
      </Pressable>
    );
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {flecha(-1)}
      <View accessibilityLiveRegion="polite">
        <Texto rol="nota" tono="suave" estilo={{ fontVariant: ['tabular-nums'] }}>
          {lectura ?? `${pagina + 1} de ${paginas}`}
        </Texto>
      </View>
      {flecha(1)}
    </View>
  );
}

/**
 * Chips de filtro (varios activos a la vez o uno solo). En teléfono se desplazan en una fila;
 * desde tableta se reparten en varias filas para que ninguno quede cortado.
 */
export function Chips<T extends string>({
  opciones,
  activos,
  alCambiar,
  etiqueta,
  varias,
}: {
  opciones: readonly { valor: T; etiqueta: string; icono?: NombreIcono }[];
  activos: readonly T[];
  alCambiar: (v: T) => void;
  etiqueta: string;
  /** Se pueden marcar varias: una lista larga no se cierra al marcar la primera. */
  varias?: boolean;
}) {
  const t = useTema();
  const v = useVentana();
  const desplazador = useRef<ComponentRef<typeof ScrollView>>(null);
  const yaCentrado = useRef(false);
  const [orilla, setOrilla] = useState({ x: 0, ancho: 0, total: 0 });
  // Con sitio para varias filas, una lista larga va por páginas en el mismo espacio, y abre en la
  // de lo elegido.
  const larga = v.amplia && opciones.length > 14;
  const paginas = larga ? Math.ceil(opciones.length / 10) : 1;
  const [pagina, setPagina] = useState(() =>
    Math.max(0, Math.floor(opciones.findIndex((o) => activos.includes(o.valor)) / 10)),
  );
  const [altos, setAltos] = useState<Record<number, number>>({});
  const aqui = Math.min(pagina, paginas - 1);
  const chips = opciones.map((o) => {
    const activo = activos.includes(o.valor);
    return (
      <Tocable
        key={o.valor}
        onLayout={
          activo
            ? (e) => {
                // La opción elegida se deja a la vista aunque esté al final de la fila.
                if (yaCentrado.current) return;
                yaCentrado.current = true;
                const x = e.nativeEvent.layout.x;
                if (x > 0)
                  desplazador.current?.scrollTo({ x: Math.max(0, x - 16), animated: false });
              }
            : undefined
        }
        accessibilityRole="checkbox"
        aria-checked={activo}
        onPress={() => {
          hapticos.toque();
          alCambiar(o.valor);
        }}
        hundir={0.94}
        estilo={{
          minHeight: tactilMinimo,
          paddingHorizontal: 16,
          borderRadius: t.radio.pildora,
          backgroundColor: activo ? t.c.accion : t.c.elevada,
          boxShadow: activo ? undefined : t.sombra.control,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
        }}
      >
        {o.icono ? (
          <Icono nombre={o.icono} tamano={18} color={activo ? t.c.sobreAccion : t.c.textoSuave} />
        ) : null}
        <Texto
          rol="etiqueta"
          color={activo ? t.c.sobreAccion : t.c.texto}
          estilo={{ fontFamily: t.fuente(activo ? 'seminegrita' : 'normal') }}
        >
          {o.etiqueta}
        </Texto>
      </Tocable>
    );
  });
  if (v.amplia) {
    return (
      <View accessibilityLabel={etiqueta} style={{ gap: 8 }}>
        {/* Todas las páginas se miden desde el principio: al pasar, nada de abajo se mueve. */}
        <View style={{ minHeight: Math.max(0, ...Object.values(altos)) }}>
          {Array.from({ length: paginas }, (_, k) => (
            <View
              key={k}
              aria-hidden={k !== aqui}
              onLayout={(e) => {
                const h = e.nativeEvent.layout.height;
                if (larga) setAltos((x) => (x[k] === h ? x : { ...x, [k]: h }));
              }}
              pointerEvents={k === aqui ? 'auto' : 'none'}
              style={[
                { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 2 },
                k === aqui
                  ? null
                  : [
                      { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0 },
                      // Ni el teclado entra en las que no se ven.
                      Platform.OS === 'web'
                        ? ({ visibility: 'hidden' } as unknown as ViewStyle)
                        : null,
                    ],
              ]}
            >
              {larga ? chips.slice(k * 10, k * 10 + 10) : chips}
            </View>
          ))}
        </View>
        {larga ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Pasador pagina={aqui} paginas={paginas} que="opciones" alIr={setPagina} />
            {varias && activos.length > 0 ? (
              // Las marcadas pueden quedar en otra página.
              <Texto rol="nota" tono="suave">
                {activos.length === 1 ? '1 marcada' : `${activos.length} marcadas`}
              </Texto>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  }
  return (
    <ScrollView
      ref={desplazador}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={etiqueta}
      scrollEventThrottle={32}
      onLayout={(e) => {
        const ancho = e.nativeEvent.layout.width;
        setOrilla((o) => (o.ancho === ancho ? o : { ...o, ancho }));
      }}
      onContentSizeChange={(total) => setOrilla((o) => (o.total === total ? o : { ...o, total }))}
      onScroll={(e) => {
        const x = Math.max(0, e.nativeEvent.contentOffset.x);
        setOrilla((o) => (x > 4 === o.x > 4 && finDe({ ...o, x }) === finDe(o) ? o : { ...o, x }));
      }}
      style={[{ flexGrow: 0, flexShrink: 0, margin: -4 }, desvanecer(orilla.x > 4, !finDe(orilla))]}
      contentContainerStyle={{ gap: 8, padding: 4, alignItems: 'center' }}
    >
      {chips}
    </ScrollView>
  );
}

/** ¿La fila ya está al final, sin nada escondido a la derecha? */
const finDe = (o: { x: number; ancho: number; total: number }) => o.x + o.ancho >= o.total - 4;

/** Donde la fila sigue, el borde se desvanece: dice "hay más" en vez de cortar una palabra. */
export function desvanecer(izquierda: boolean, derecha: boolean): StyleProp<ViewStyle> {
  if (Platform.OS !== 'web' || (!izquierda && !derecha)) return undefined;
  const mascara = `linear-gradient(90deg, ${izquierda ? 'transparent, black 28px' : 'black, black'}, ${derecha ? 'black calc(100% - 28px), transparent' : 'black, black'})`;
  return { maskImage: mascara, WebkitMaskImage: mascara } as unknown as ViewStyle;
}

// ------------------------------------------------------------------ progreso y cifras

/** La luz de arriba de una barra llena. */
export const BRILLO_BARRA =
  'linear-gradient(180deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0) 60%)';

export function Barra({
  valor,
  tono = 'primario',
  etiqueta,
  alto = 10,
  sobreTinta,
  motiva,
}: {
  /** La barra va en la tarjeta de tinta. */
  sobreTinta?: boolean;
  valor: number;
  tono?: 'primario' | 'entrada' | 'aviso' | 'peligro' | 'exito';
  etiqueta: string;
  alto?: number;
  /**
   * Llenarla es la buena noticia (una meta, un pago, un SAN): un destello la recorre hacia donde
   * crece, y lleva marcas en los cuartos. Un límite de gasto nunca la lleva.
   */
  motiva?: boolean;
}) {
  const t = useTema();
  const [ancho, setAncho] = useState(0);
  const color = {
    primario: t.c.primario,
    entrada: t.c.entrada,
    aviso: t.c.aviso,
    peligro: t.c.peligro,
    exito: t.c.exito,
  }[tono];
  const v = Math.max(0, Math.min(1, valor));
  const lleno = useSuave(v, true);
  const alta = motiva ? Math.max(alto, 12) : alto;
  const marcas = motiva && ancho > 120 && v < 1;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={etiqueta}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
      onLayout={motiva ? (e) => setAncho(e.nativeEvent.layout.width) : undefined}
      style={{
        height: alta,
        borderRadius: alta / 2,
        backgroundColor: sobreTinta ? t.c.tintaLinea : t.c.superficieAlt,
        boxShadow: t.sombra.hundida,
        overflow: 'hidden',
      }}
    >
      {marcas
        ? [0.25, 0.5, 0.75].map((x) => (
            <View
              key={x}
              style={{
                position: 'absolute',
                left: ancho * x - 1,
                top: alta * 0.28,
                width: 2,
                height: alta * 0.44,
                borderRadius: 1,
                backgroundColor: sobreTinta ? t.c.sobreTintaSuave : t.c.bordeFuerte,
                opacity: 0.55,
              }}
            />
          ))
        : null}
      <Animated.View
        style={{
          width: lleno.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
          // Con algo adentro, siempre se ve algo.
          minWidth: v > 0 ? alta : 0,
          height: '100%',
          borderRadius: alta / 2,
          overflow: 'hidden',
          backgroundColor: sobreTinta && tono === 'primario' ? t.c.cinta[2] : color,
          backgroundImage:
            'linear-gradient(90deg, rgba(255,255,255,0) 40%, rgba(255,255,255,0.34) 100%)',
        }}
      >
        {motiva && v > 0 ? <Destello cada={v >= 1 ? 2400 : 3200} fuerza={0.62} /> : null}
      </Animated.View>
    </View>
  );
}

/** Cifra clave con su etiqueta y una nota debajo (KPI). */
export function Kpi({
  etiqueta,
  valor,
  nota,
  tonoNota,
  grande,
}: {
  etiqueta: string;
  valor: ReactNode;
  nota?: string;
  tonoNota?: Tono;
  grande?: boolean;
}) {
  return (
    <View style={{ gap: 4 }}>
      <Texto rol="apoyo" tono="suave">
        {etiqueta}
      </Texto>
      {typeof valor === 'string' ? (
        <Texto rol={grande ? 'cifraGrande' : 'cifra'}>{valor}</Texto>
      ) : (
        valor
      )}
      {nota ? (
        <Texto rol="nota" tono={tonoNota ?? 'tenue'}>
          {nota}
        </Texto>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------------ estados

/** Esqueleto de carga: anima la opacidad (salvo con "reducir movimiento") y se oculta al lector. */
export function Esqueleto({
  alto = 16,
  ancho = '100%',
  radio,
}: {
  alto?: number;
  ancho?: number | `${number}%`;
  radio?: number;
}) {
  const t = useTema();
  const [op] = useState(() => new Animated.Value(0.6));
  useEffect(() => {
    if (t.movimientoReducido) return;
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(op, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(op, {
          toValue: 0.6,
          duration: 700,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [op, t.movimientoReducido]);
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        height: alto,
        width: ancho,
        borderRadius: radio ?? t.radio.sm,
        backgroundColor: t.c.superficieAlt,
        opacity: op,
      }}
    />
  );
}

export function Cargando({ etiqueta = 'Cargando' }: { etiqueta?: string }) {
  const t = useTema();
  return (
    <View
      accessibilityLabel={etiqueta}
      accessibilityRole="progressbar"
      style={{ padding: 32, alignItems: 'center' }}
    >
      <ActivityIndicator color={t.c.primario} />
    </View>
  );
}

/**
 * El estado de algo en dos palabras. En vez de una píldora, los dos aros del logo dicen el tono y
 * el texto va al lado: se lee como parte de la fila y no como un botón.
 */
export function Insignia({
  etiqueta,
  tono = 'neutro',
  icono,
}: {
  etiqueta: string;
  tono?: 'neutro' | 'primario' | 'entrada' | 'aviso' | 'peligro' | 'exito';
  /** En lugar de los aros, cuando el estado tiene su propio dibujo. */
  icono?: NombreIcono;
}) {
  const t = useTema();
  const color = {
    neutro: t.c.textoTenue,
    primario: t.c.primario,
    entrada: t.c.entrada,
    aviso: t.c.aviso,
    peligro: t.c.peligro,
    exito: t.c.exito,
  }[tono];
  return (
    <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      {icono ? (
        <Icono nombre={icono} tamano={16} color={color} />
      ) : (
        <View style={{ width: 13, height: 9 }}>
          <View
            style={{
              position: 'absolute',
              left: 5,
              top: 0.5,
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: color,
              opacity: 0.4,
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: 0,
              top: 0.5,
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: color,
            }}
          />
        </View>
      )}
      <Texto rol="rotulo" color={color} lineas={1}>
        {etiqueta}
      </Texto>
    </View>
  );
}

/** El icono de una categoría o una meta, con el color de su familia y sin caja. */
export function IconoCategoria({ nombre, tamano = 22 }: { nombre: string; tamano?: number }) {
  const t = useTema();
  const tinte = tinteDe(nombre);
  return (
    <Icono nombre={nombre} tamano={tamano} color={tinte ? t.c.tintes[tinte][1] : t.c.textoSuave} />
  );
}

/** Un símbolo corto (RD$, €) en el lugar del icono de una fila. */
export function Sello({ texto }: { texto: string }) {
  const s = useEstilosBase();
  const t = useTema();
  return (
    <View
      style={[
        s.filaIcono,
        {
          backgroundColor: t.c.superficieAlt,
          boxShadow: t.sombra.ficha,
          backgroundImage: LUZ_FICHA[t.esquema],
        },
      ]}
    >
      <Texto rol="rotulo">{texto}</Texto>
    </View>
  );
}

export function Avatar({
  nombre,
  imagen,
  tamano = 40,
}: {
  nombre: string;
  /** Su foto o su dibujo. Sin imagen, van las iniciales. */
  imagen?: string | null;
  tamano?: number;
}) {
  const t = useTema();
  return (
    <View
      accessibilityElementsHidden
      style={{
        width: tamano,
        height: tamano,
        borderRadius: tamano / 2,
        backgroundColor: t.c.primarioSuave,
        backgroundImage: LUZ_FICHA[t.esquema],
        boxShadow: t.sombra.ficha,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {imagen ? (
        <Image
          source={{ uri: imagen }}
          style={{ width: tamano, height: tamano }}
          contentFit="cover"
        />
      ) : (
        <RNText
          style={[
            t.texto(tamano >= 72 ? 'titulo' : 'etiqueta'),
            { color: t.c.primario, fontFamily: t.fuente('seminegrita') },
          ]}
        >
          {iniciales(nombre)}
        </RNText>
      )}
    </View>
  );
}

// ------------------------------------------------------------------ estilos

const useEstilosBase = crearEstilos((t) => ({
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  presionado: { opacity: 0.85 },
  deshabilitado: { opacity: 0.45 },
  tarjeta: { borderRadius: t.radio.lg },
  tarjetaRelleno: { padding: 18 },
  crece: { flexGrow: 1 },
  tarjetaCrece: { flexGrow: 1, justifyContent: 'space-around' },
  seccionCajaCrece: { flexGrow: 1, justifyContent: 'space-around' },
  filaIcono: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seccion: { gap: t.esp.md },
  seccionCabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 32,
    gap: 8,
  },
  seccionSombra: {
    borderRadius: t.radio.lg,
    backgroundColor: t.c.superficie,
    boxShadow: t.sombra.tarjeta,
  },
  seccionCaja: { borderRadius: t.radio.lg, overflow: 'hidden' },
  seccionPie: { paddingHorizontal: 4 },
  boton: {
    maxWidth: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonAncho: { alignSelf: 'stretch' },
  botonTexto: { flexShrink: 1 },
  botonAjustado: { alignSelf: 'flex-start' },
  filaBase: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.esp.md,
    minHeight: 64,
    paddingHorizontal: t.esp.lg,
    paddingVertical: 10,
  },
  filaCuerpo: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    flexWrap: Platform.OS === 'web' ? 'wrap' : 'nowrap',
    alignItems: 'center',
    columnGap: t.esp.md,
    rowGap: 2,
  },
  filaTexto: { flex: 1, minWidth: 0, gap: 2 },
  filaValor: { alignItems: 'flex-end', marginLeft: 'auto', gap: 2 },
  campo: { gap: 6 },
  campoCaja: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 56,
    borderRadius: t.radio.md,
    paddingHorizontal: 16,
    backgroundColor: t.c.superficie,
  },
  campoInput: {
    flex: 1,
    // Sin esto, el campo no cede y aplasta su icono en un teléfono estrecho.
    minWidth: 0,
    minHeight: 46,
    paddingVertical: 10,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as object) : null),
  },
}));

/**
 * Lo que se puede hacer con una cuenta, una tarjeta o un viaje. En el teléfono, botones redondos
 * con su nombre debajo, en una sola fila; en pantallas anchas, botones normales.
 */
export function Acciones({
  opciones,
  iguales,
  enTarjeta,
}: {
  /** Van dentro de una tarjeta blanca: su fondo se distingue de ella. */
  enTarjeta?: boolean;
  /** Todas pesan lo mismo (los favoritos): ninguna va resaltada. */
  iguales?: boolean;
  opciones: readonly (
    | {
        etiqueta: string;
        icono: NombreIcono;
        alPresionar: () => void;
        cargando?: boolean;
        deshabilitado?: boolean;
        /** Borra algo: va en rojo. */
        borra?: boolean;
        /** El icono es de una categoría: lleva su color. */
        deCategoria?: boolean;
      }
    | null
    | false
  )[];
}) {
  const t = useTema();
  const v = useVentana();
  const vivas = opciones.filter((o) => !!o);
  if (vivas.length === 0) return null;
  const apretadas = vivas.length > 3 && vivas.some((o) => o.borra);
  if (v.amplia)
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.sm }}>
        {vivas.map((o, i) =>
          // Con cuatro acciones, borrar va como icono al final: así caben en una sola fila.
          o.borra && apretadas ? (
            <BotonIcono
              key={o.etiqueta}
              icono={o.icono}
              etiqueta={o.etiqueta}
              tono="peligro"
              alPresionar={o.alPresionar}
            />
          ) : (
            <Boton
              key={o.etiqueta}
              variante={o.borra ? 'borrar' : i === 0 && !iguales ? 'primario' : 'secundario'}
              deshabilitado={o.deshabilitado}
              etiqueta={o.etiqueta}
              icono={o.icono}
              tamano={apretadas ? 'sm' : undefined}
              cargando={o.cargando}
              alPresionar={o.alPresionar}
            />
          ),
        )}
      </View>
    );
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-evenly', gap: t.esp.sm }}>
      {vivas.map((o, k) => {
        const i = iguales ? 1 : k;
        const tinte = o.deCategoria ? tinteDe(o.icono) : undefined;
        const colorIcono =
          i === 0
            ? t.c.sobreAccion
            : o.borra
              ? t.c.peligro
              : tinte
                ? t.c.tintes[tinte][1]
                : t.c.texto;
        return (
          <Tocable
            key={o.etiqueta}
            accessibilityRole="button"
            accessibilityLabel={o.etiqueta}
            aria-busy={!!o.cargando}
            aria-disabled={!!(o.cargando || o.deshabilitado)}
            disabled={o.cargando || o.deshabilitado}
            hundir={0.93}
            onPress={() => {
              hapticos.impacto();
              o.alPresionar();
            }}
            estilo={{ flex: 1, maxWidth: 110, alignItems: 'center', gap: 8 }}
          >
            <View
              style={{
                width: 58,
                height: 58,
                borderRadius: 20,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: i === 0 ? t.c.accion : enTarjeta ? t.c.control : t.c.elevada,
                boxShadow: i === 0 ? t.sombra.control : enTarjeta ? undefined : t.sombra.tarjeta,
              }}
            >
              {o.cargando ? (
                <ActivityIndicator color={i === 0 ? t.c.sobreAccion : t.c.texto} />
              ) : (
                <Icono
                  nombre={o.icono}
                  tamano={25}
                  color={colorIcono}
                  peso={i === 0 ? 'bold' : 'regular'}
                />
              )}
            </View>
            <Texto rol="rotulo" alinear="center" lineas={2}>
              {o.etiqueta}
            </Texto>
          </Tocable>
        );
      })}
    </View>
  );
}
