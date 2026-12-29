// Catálogo cerrado de componentes de Koontar. Todas las pantallas se construyen con estos;
// cada uno lee el tema activo, tiene sus estados (presionado, deshabilitado, cargando, error)
// y su accesibilidad. Se ven todos juntos en /sistema.
import { claro, type RolTexto, tactilMinimo } from '@koontar/tokens';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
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

import { RelieveTinta } from './cinta';
import { hapticos } from './hapticos';
import { Icono, tinteDe, type NombreIcono } from './iconos';
import { Tocable, useSuave } from './movimiento';
import { crearEstilos, useTema } from './tema';
import { useVentana } from './ventana';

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
  return (
    <RNText
      numberOfLines={lineas}
      accessibilityRole={rolAccesible}
      selectable={seleccionable}
      style={[t.texto(rol), { color: color ?? colores[tono], textAlign: alinear }, estilo]}
    >
      {children}
    </RNText>
  );
}

export function Titulo({ children, rol = 'titulo' }: { children: ReactNode; rol?: RolTexto }) {
  return (
    <Texto rol={rol} rolAccesible="header">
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
}: {
  children: ReactNode;
  alPresionar?: () => void;
  etiqueta?: string;
  estilo?: StyleProp<ViewStyle>;
  relleno?: boolean;
  tono?: 'superficie' | 'tinta' | 'suave';
}) {
  const t = useTema();
  const s = useEstilosBase();
  const fondo =
    tono === 'tinta' ? t.c.tinta : tono === 'suave' ? t.c.superficieAlt : t.c.superficie;
  const base = [
    s.tarjeta,
    {
      backgroundColor: fondo,
      boxShadow:
        tono === 'tinta' ? t.sombra.tinta : tono === 'superficie' ? t.sombra.tarjeta : undefined,
    },
    tono === 'tinta' && { borderRadius: t.radio.xl, overflow: 'hidden' as const },
    relleno && s.tarjetaRelleno,
    estilo,
  ];
  const dentro = (
    <>
      {tono === 'tinta' ? <RelieveTinta /> : null}
      {children}
    </>
  );
  if (!alPresionar) return <View style={base}>{dentro}</View>;
  return (
    <Tocable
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
}: {
  titulo?: string;
  accion?: { etiqueta: string; alPresionar: () => void };
  pie?: string;
  children: ReactNode;
  sinCaja?: boolean;
}) {
  const s = useEstilosBase();
  return (
    <View style={s.seccion}>
      {titulo || accion ? (
        <View style={s.seccionCabecera}>
          {titulo ? (
            <Texto rol="subtitulo" rolAccesible="header">
              {titulo}
            </Texto>
          ) : (
            <View />
          )}
          {accion ? <Enlace etiqueta={accion.etiqueta} alPresionar={accion.alPresionar} /> : null}
        </View>
      ) : null}
      {sinCaja ? (
        children
      ) : (
        // La sombra va afuera: con las esquinas recortadas no se vería.
        <View style={s.seccionSombra}>
          <View style={s.seccionCaja}>{children}</View>
        </View>
      )}
      {pie ? (
        <Texto rol="nota" tono="tenue" estilo={s.seccionPie}>
          {pie}
        </Texto>
      ) : null}
    </View>
  );
}

export function Divisor({ sangria = 0 }: { sangria?: number }) {
  const t = useTema();
  return <View style={{ height: 1, backgroundColor: t.c.divisor, marginLeft: sangria }} />;
}

// ------------------------------------------------------------------ acciones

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
      accessibilityState={{ disabled: !!off, busy: !!cargando }}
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
        },
        ancho ? s.botonAncho : s.botonAjustado,
        (pressed || hovered) && { backgroundColor: presionado },
        off && s.deshabilitado,
      ]}
    >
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
            estilo={[s.botonTexto, tamano === 'sm' && { fontFamily: t.fuente('seminegrita') }]}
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
}: {
  icono: NombreIcono;
  etiqueta: string;
  alPresionar: () => void;
  tamano?: number;
  tono?: 'normal' | 'primario' | 'suave';
  activo?: boolean;
  /** Botón redondo con superficie propia: el de volver y los de la cabecera. */
  relieve?: boolean;
}) {
  const t = useTema();
  const color = tono === 'primario' ? t.c.primario : tono === 'suave' ? t.c.textoSuave : t.c.texto;
  return (
    <Tocable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ selected: activo }}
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
 * Fila de lista. El icono va en gris; si es el de una categoría (`deCategoria`), lleva el color
 * de su familia, para encontrarla de un vistazo.
 */
export function Fila({
  titulo,
  subtitulo,
  icono,
  deCategoria,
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
}: {
  titulo: string;
  subtitulo?: string;
  icono?: NombreIcono | string;
  deCategoria?: boolean;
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
}) {
  const t = useTema();
  const s = useEstilosBase();
  // Un botón dentro de una fila que también se toca serían dos botones anidados: inválido en
  // la web y confuso para un lector de pantalla. Entonces el final queda al lado, no dentro.
  // Con letra grande en un teléfono, el icono le deja su sitio al nombre.
  const v = useVentana();
  const sinIcono = !v.amplia && t.escalaLetra > 1.15 && valor !== undefined;
  const finFuera = !!alPresionar && !!fin && !!finTocable;
  const tinte = deCategoria && icono ? tinteDe(icono) : undefined;
  const [fondoIcono, colorIcono] = destructiva
    ? [t.c.peligroSuave, t.c.peligro]
    : tinte
      ? t.c.tintes[tinte]
      : [t.c.superficieAlt, t.c.texto];
  const contenido = (
    <>
      {inicio ??
        (icono && !sinIcono ? (
          <View style={[s.filaIcono, { backgroundColor: fondoIcono }]}>
            <Icono nombre={icono} tamano={22} color={colorIcono} />
          </View>
        ) : null)}
      <View style={s.filaTexto}>
        <Texto rol="cuerpo" tono={destructiva ? 'peligro' : 'normal'} lineas={2}>
          {titulo}
        </Texto>
        {subtitulo ? (
          <Texto rol="nota" tono="tenue" lineas={2}>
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
      {finFuera ? null : fin}
      {flecha || (alPresionar && flecha !== false) ? (
        <Icono nombre="caret-right" tamano={16} color={t.c.textoTenue} peso="bold" />
      ) : null}
    </>
  );
  if (!alPresionar) {
    return (
      <View style={[s.filaBase, seleccionada && { backgroundColor: t.c.primarioSuave }]}>
        {contenido}
      </View>
    );
  }
  const tocable = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiquetaAccesible ?? [titulo, subtitulo].filter(Boolean).join(', ')}
      accessibilityState={{ selected: seleccionada }}
      onPress={() => {
        hapticos.toque();
        alPresionar();
      }}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        s.filaBase,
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
}: {
  titulo: string;
  subtitulo?: string;
  valor: boolean;
  alCambiar: (v: boolean) => void;
  icono?: NombreIcono;
  deshabilitado?: boolean;
}) {
  const t = useTema();
  return (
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
      }
    />
  );
}

// ------------------------------------------------------------------ campos

export function Campo({
  etiqueta,
  ayuda,
  error,
  icono,
  sufijo,
  sinEtiqueta,
  ...props
}: TextInputProps & {
  etiqueta: string;
  /** El nombre solo se dice al lector de pantalla: el campo ya se explica (Buscar). */
  sinEtiqueta?: boolean;
  ayuda?: string;
  error?: string;
  icono?: NombreIcono;
  sufijo?: ReactNode;
}) {
  const t = useTema();
  const s = useEstilosBase();
  const [foco, setFoco] = useState(false);
  return (
    <View style={s.campo}>
      {sinEtiqueta ? null : (
        <Texto rol="etiqueta" tono="suave">
          {etiqueta}
        </Texto>
      )}
      <View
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
        <TextInput
          accessibilityLabel={etiqueta}
          accessibilityHint={ayuda}
          placeholderTextColor={t.c.textoTenue}
          {...props}
          onFocus={(e) => {
            setFoco(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFoco(false);
            props.onBlur?.(e);
          }}
          style={[s.campoInput, t.texto('cuerpo'), { color: t.c.texto }, props.style]}
        />
        {sufijo}
      </View>
      {error ? (
        <View style={s.fila} accessibilityRole="alert" accessibilityLiveRegion="polite">
          <Icono nombre="warning-circle" tamano={16} color={t.c.peligro} />
          <Texto rol="nota" tono="peligro">
            {error}
          </Texto>
        </View>
      ) : ayuda ? (
        <Texto rol="nota" tono="tenue">
          {ayuda}
        </Texto>
      ) : null}
    </View>
  );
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
}: {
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
      aria-label={etiqueta}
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
      <Texto rol="etiqueta" tono="suave">
        {etiqueta}
      </Texto>
      <Pressable
        accessible={false}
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
      </Pressable>
      {error ? (
        <View style={s.fila} accessibilityRole="alert" accessibilityLiveRegion="polite">
          <Icono nombre="warning-circle" tamano={16} color={t.c.peligro} />
          <Texto rol="nota" tono="peligro">
            {error}
          </Texto>
        </View>
      ) : ayuda ? (
        <Texto rol="nota" tono="tenue">
          {ayuda}
        </Texto>
      ) : null}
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
        <Texto rol="etiqueta" tono="peligro">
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
          <Texto rol="etiqueta" tono="suave">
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
      {opciones.map((o) => {
        const activo = o.valor === valor;
        return (
          <Pressable
            key={o.valor}
            accessibilityRole="radio"
            accessibilityState={{ checked: activo }}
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
              backgroundColor: activo ? t.c.controlActivo : 'transparent',
              boxShadow: activo ? t.sombra.control : undefined,
            }}
          >
            {o.icono ? (
              <Icono nombre={o.icono} tamano={18} color={activo ? t.c.texto : t.c.textoSuave} />
            ) : null}
            <Texto
              rol="etiqueta"
              tono={activo ? 'normal' : 'suave'}
              lineas={1}
              estilo={activo ? { fontFamily: t.fuente('seminegrita') } : undefined}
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
      style={{ flexGrow: 0, flexShrink: 0 }}
      contentContainerStyle={{ flexGrow: ancho ? 1 : 0, alignItems: 'flex-start' }}
    >
      {contenido}
    </ScrollView>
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
}: {
  opciones: readonly { valor: T; etiqueta: string; icono?: NombreIcono }[];
  activos: readonly T[];
  alCambiar: (v: T) => void;
  etiqueta: string;
}) {
  const t = useTema();
  const v = useVentana();
  const desplazador = useRef<ComponentRef<typeof ScrollView>>(null);
  const yaCentrado = useRef(false);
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
        accessibilityState={{ checked: activo }}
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
        <Texto rol="etiqueta" color={activo ? t.c.sobreAccion : t.c.texto}>
          {o.etiqueta}
        </Texto>
      </Tocable>
    );
  });
  if (v.amplia) {
    return (
      <View
        accessibilityLabel={etiqueta}
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 2 }}
      >
        {chips}
      </View>
    );
  }
  return (
    <ScrollView
      ref={desplazador}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={etiqueta}
      style={{ flexGrow: 0, flexShrink: 0, margin: -4 }}
      contentContainerStyle={{ gap: 8, padding: 4, alignItems: 'center' }}
    >
      {chips}
    </ScrollView>
  );
}

// ------------------------------------------------------------------ progreso y cifras

export function Barra({
  valor,
  tono = 'primario',
  etiqueta,
  alto = 10,
  sobreTinta,
}: {
  /** La barra va en la tarjeta de tinta. */
  sobreTinta?: boolean;
  valor: number;
  tono?: 'primario' | 'entrada' | 'aviso' | 'peligro' | 'exito';
  etiqueta: string;
  alto?: number;
}) {
  const t = useTema();
  const color = {
    primario: t.c.primario,
    entrada: t.c.entrada,
    aviso: t.c.aviso,
    peligro: t.c.peligro,
    exito: t.c.exito,
  }[tono];
  const v = Math.max(0, Math.min(1, valor));
  const lleno = useSuave(v, true);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={etiqueta}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
      style={{
        height: alto,
        borderRadius: alto / 2,
        backgroundColor: sobreTinta ? t.c.tintaLinea : t.c.superficieAlt,
        overflow: 'hidden',
      }}
    >
      <Animated.View
        style={{
          width: lleno.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
          height: '100%',
          borderRadius: alto / 2,
          backgroundColor: sobreTinta && tono === 'primario' ? t.c.cinta[2] : color,
        }}
      />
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
    // Ancho según su cifra: si dos no caben en la fila, la segunda baja en vez de partir el monto.
    <View style={{ gap: 4, minWidth: 140, flexGrow: 1, flexBasis: 'auto' }}>
      <Texto rol="etiqueta" tono="suave">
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

export function Insignia({
  etiqueta,
  tono = 'neutro',
}: {
  etiqueta: string;
  tono?: 'neutro' | 'primario' | 'entrada' | 'aviso' | 'peligro' | 'exito';
}) {
  const t = useTema();
  const [fondo, color] = {
    neutro: [t.c.superficieAlt, t.c.textoSuave],
    primario: [t.c.primarioSuave, t.c.primario],
    entrada: [t.c.entradaSuave, t.c.entrada],
    aviso: [t.c.avisoSuave, t.c.aviso],
    peligro: [t.c.peligroSuave, t.c.peligro],
    exito: [t.c.exitoSuave, t.c.exito],
  }[tono];
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: t.radio.pildora,
        backgroundColor: fondo,
      }}
    >
      <Texto rol="rotulo" color={color}>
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
    <View style={[s.filaIcono, { backgroundColor: t.c.superficieAlt }]}>
      <Texto rol="rotulo">{texto}</Texto>
    </View>
  );
}

export function Avatar({ nombre, tamano = 40 }: { nombre: string; tamano?: number }) {
  const t = useTema();
  const iniciales =
    nombre
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'K';
  return (
    <View
      accessibilityElementsHidden
      style={{
        width: tamano,
        height: tamano,
        borderRadius: tamano / 2,
        backgroundColor: t.c.primarioSuave,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <RNText
        style={[t.texto('etiqueta'), { color: t.c.primario, fontFamily: t.fuente('seminegrita') }]}
      >
        {iniciales}
      </RNText>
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
  filaIcono: {
    width: 40,
    height: 40,
    borderRadius: 13,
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
  filaTexto: { flex: 1, gap: 2 },
  filaValor: { alignItems: 'flex-end', gap: 2 },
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
}: {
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
  if (v.amplia)
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.sm }}>
        {vivas.map((o, i) => (
          <Boton
            key={o.etiqueta}
            variante={o.borra ? 'borrar' : i === 0 && !iguales ? 'primario' : 'secundario'}
            deshabilitado={o.deshabilitado}
            etiqueta={o.etiqueta}
            icono={o.icono}
            cargando={o.cargando}
            alPresionar={o.alPresionar}
          />
        ))}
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
            accessibilityState={{ busy: !!o.cargando, disabled: !!(o.cargando || o.deshabilitado) }}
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
                backgroundColor: i === 0 ? t.c.accion : t.c.elevada,
                boxShadow: i === 0 ? t.sombra.control : t.sombra.tarjeta,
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
