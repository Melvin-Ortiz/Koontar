// Las piezas de las pantallas donde se crea o se anota algo: el monto manda arriba, lo que se elige
// se ve con su dato al lado y el pie dice, en una frase, qué se va a guardar.
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';

import { sinTildes } from '@/lib/nombres';

import { FondoMonto } from './cinta';
import { Avatar, Boton, Campo, Etiqueta, MensajeError, Texto, type Guia } from './componentes';
import { simbolo } from './dinero';
import { limpiar } from './entrada';
import { Hoja } from './estructura';
import { hapticos } from './hapticos';
import { Icono, type NombreIcono } from './iconos';
import { TemaOscuro, useTema } from './tema';
import { useVentana } from './ventana';

// ------------------------------------------------------------------ el monto

type DatosMonto = {
  titulo: string;
  /** Lo escrito, sin comas; vacío si no hay nada. */
  valor: string;
  alEscribir: (x: string) => void;
  alEnviar?: () => void;
  moneda: string;
  alCambiarMoneda?: () => void;
  /** Dinero que entra: la cifra va en verde. */
  entrada?: boolean;
  /** Puede ser negativo: una cuenta en rojo. */
  conSigno?: boolean;
  error?: string;
  /** Lo que se cobra en la moneda de la cuenta, si el monto está en otra. */
  cobro?: { texto: string; lectura: string; alCorregir: () => void };
  /** Mide lo mismo que el primer apartado de al lado: las dos líneas quedan a la misma altura. */
  alto?: number;
  /** La postura del dibujo: cada clase de movimiento tiene la suya. */
  giro?: number;
  /** Qué pasa con este monto, dicho mientras se escribe. */
  efecto?: { texto: string; alerta?: boolean } | null;
  ejemplo?: string;
  /** Va suelto, no como cabeza de una tarjeta. */
  suelto?: boolean;
  /** Empieza con el cursor puesto. En un teléfono abriría el teclado de golpe. */
  enfocar?: boolean;
};

/** Dónde se escribe un monto: la cifra que manda en la pantalla, sobre su propio fondo. */
export function PanelMonto(p: DatosMonto) {
  const t = useTema();
  const abajo = p.suelto ? t.radio.xl : 0;
  const arriba = p.suelto ? t.radio.xl : t.radio.lg;
  return (
    <View
      style={{
        borderTopLeftRadius: arriba,
        borderTopRightRadius: arriba,
        borderBottomLeftRadius: abajo,
        borderBottomRightRadius: abajo,
        overflow: 'hidden',
        minHeight: p.alto,
        boxShadow: p.suelto ? t.sombra.tinta : undefined,
      }}
    >
      <FondoMonto giro={p.giro} />
      <TemaOscuro>
        <CuerpoMonto {...p} />
      </TemaOscuro>
    </View>
  );
}

function CuerpoMonto({
  titulo,
  valor,
  alEscribir,
  alEnviar,
  moneda,
  alCambiarMoneda,
  entrada,
  conSigno,
  error,
  cobro,
  efecto,
  ejemplo = '0.00',
  enfocar,
}: DatosMonto) {
  const t = useTema();
  const v = useVentana();
  const telefono = !v.amplia;
  const escrito = conMiles(valor);
  // Con muchas cifras la letra baja lo justo: el monto nunca se corta ni se parte.
  const largo = `${simbolo(moneda)} ${escrito || ejemplo}`.length;
  const tope = telefono ? 13 : 15;
  const base = Number(t.texto('cifraHeroe').fontSize);
  const tam = largo > tope ? Math.max(26, Math.round((base * tope) / largo)) : undefined;
  return (
    <View
      style={{
        flexGrow: 1,
        justifyContent: 'space-between',
        gap: telefono ? 10 : 0,
        paddingHorizontal: telefono ? t.esp.lg : t.esp.xl,
        paddingTop: telefono ? 10 : 14,
        paddingBottom: telefono ? 14 : 18,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          minHeight: 44,
        }}
      >
        <View style={{ flexShrink: 1 }}>
          <Texto rol="etiqueta" tono="suave">
            {titulo}
          </Texto>
        </View>
        {alCambiarMoneda ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Moneda del monto: ${moneda}. Cambiar`}
            onPress={alCambiarMoneda}
            hitSlop={4}
            style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              minHeight: 38,
              paddingLeft: 14,
              paddingRight: 10,
              borderRadius: t.radio.md,
              backgroundColor: t.c.paneles.base[hovered ? 0 : 2],
              borderWidth: 1,
              borderColor: t.c.tintaLinea,
            })}
          >
            <Texto rol="etiqueta" estilo={{ fontFamily: t.fuente('seminegrita') }}>
              {moneda}
            </Texto>
            <Icono nombre="caret-down" tamano={14} color={t.c.textoSuave} />
          </Pressable>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Texto
          rol="cifraGrande"
          tono="suave"
          estilo={tam ? { fontSize: Math.round(tam * 0.72) } : undefined}
        >
          {simbolo(moneda)}
        </Texto>
        <TextInput
          autoFocus={enfocar ?? v.grande}
          value={escrito}
          onChangeText={(x) => alEscribir(limpiar('dinero', x, { conSigno }).valor)}
          keyboardType={conSigno ? 'numbers-and-punctuation' : 'decimal-pad'}
          placeholder={ejemplo}
          placeholderTextColor={t.c.textoTenue}
          accessibilityLabel={titulo}
          onSubmitEditing={alEnviar}
          style={[
            t.texto('cifraHeroe'),
            tam ? { fontSize: tam, lineHeight: Math.round(tam * 1.14) } : null,
            {
              flex: 1,
              minWidth: 0,
              minHeight: 64,
              color: entrada ? t.c.entrada : t.c.texto,
              ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as object) : null),
            },
          ]}
        />
      </View>
      {cobro ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={cobro.lectura}
          onPress={cobro.alCorregir}
          style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}
        >
          <Texto rol="cuerpo">{cobro.texto}</Texto>
          <Icono nombre="pencil" tamano={16} color={t.c.textoSuave} />
        </Pressable>
      ) : null}
      <View style={{ gap: 12 }}>
        <View style={{ height: 1, backgroundColor: t.c.borde }} />
        <View accessibilityLiveRegion="polite">
          <Texto
            rol="apoyo"
            color={error || efecto?.alerta ? t.c.peligroSobreTinta : t.c.textoSuave}
            rolAccesible={error ? 'alert' : undefined}
            lineas={2}
            estilo={{ fontVariant: ['tabular-nums'] }}
          >
            {error ?? efecto?.texto ?? ' '}
          </Texto>
        </View>
      </View>
    </View>
  );
}

/** "6050" se ve "6,050" y "1234.5" se ve "1,234.5" mientras se escribe. */
function conMiles(x: string): string {
  if (x === '') return '';
  const [entero = '', ...resto] = x.split('.');
  const conComas = entero.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return resto.length ? `${conComas || '0'}.${resto.join('')}` : conComas;
}

// ------------------------------------------------------------------ elegir

export type OpcionFicha<T extends string> = {
  valor: T;
  titulo: string;
  /** El dato que ayuda a elegir: un saldo, cuánto debe, qué es. */
  detalle?: string;
  icono?: NombreIcono;
  /** Es una persona: va con sus iniciales. */
  persona?: boolean;
  /** Lo que se oye, si dice más que el título. */
  lectura?: string;
};

/** Lo que se puede elegir, cada cosa con el dato que ayuda a decidir. Todas miden lo mismo. */
export function FichasElegir<T extends string>({
  etiqueta,
  opciones,
  elegidas,
  alElegir,
  varias,
  columnas = 2,
  accion,
  llenar,
}: {
  etiqueta: string;
  opciones: readonly OpcionFicha<T>[];
  elegidas: readonly T[];
  alElegir: (v: T) => void;
  varias?: boolean;
  columnas?: number;
  /** No se queda elegida: tocarla hace algo. */
  accion?: boolean;
  /** Si la última queda sola en su fila, ocupa todo el ancho. */
  llenar?: boolean;
}) {
  const t = useTema();
  const hueco = 8 * (columnas - 1);
  return (
    <View
      accessibilityRole={varias || accion ? undefined : 'radiogroup'}
      accessibilityLabel={etiqueta}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
    >
      {opciones.map((o, k) => {
        const activa = elegidas.includes(o.valor);
        const sola = llenar && k === opciones.length - 1 && k % columnas === 0;
        return (
          <Pressable
            key={o.valor}
            accessibilityRole={accion ? 'button' : varias ? 'checkbox' : 'radio'}
            aria-checked={accion ? undefined : activa}
            accessibilityLabel={[o.lectura ?? o.titulo, o.detalle].filter(Boolean).join(', ')}
            onPress={() => {
              hapticos.toque();
              alElegir(o.valor);
            }}
            style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({
              width: sola
                ? '100%'
                : Platform.OS === 'web'
                  ? (`calc((100% - ${hueco}px) / ${columnas})` as unknown as number)
                  : `${Math.floor(100 / columnas) - 2}%`,
              minHeight: 62,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: t.radio.md,
              borderWidth: 2,
              borderColor: activa ? t.c.primario : 'transparent',
              backgroundColor: activa ? t.c.primarioSuave : hovered ? t.c.superficieAlt : t.c.fondo,
            })}
          >
            {o.persona ? (
              <Avatar nombre={o.titulo} tamano={34} />
            ) : o.icono ? (
              <Icono nombre={o.icono} tamano={22} color={activa ? t.c.primario : t.c.textoSuave} />
            ) : null}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Texto rol="etiqueta" lineas={2}>
                {o.titulo}
              </Texto>
              {o.detalle ? (
                <Texto
                  rol="nota"
                  tono="suave"
                  // En una laptop chica la cifra baja al otro renglón: nunca queda cortada.
                  lineas={2}
                  estilo={{ fontVariant: ['tabular-nums'] }}
                >
                  {o.detalle}
                </Texto>
              ) : null}
            </View>
            {accion ? <Icono nombre="plus" tamano={16} color={t.c.textoTenue} peso="bold" /> : null}
            {varias && activa ? (
              <Icono nombre="check" tamano={18} color={t.c.primario} peso="bold" />
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Un renglón con lo que ya está elegido, que se toca para cambiarlo. */
export function BotonLista({
  etiqueta,
  valor,
  detalle,
  icono,
  sinElegir,
  caja = true,
  alPresionar,
}: {
  etiqueta: string;
  valor: string;
  detalle?: string;
  icono: NombreIcono;
  sinElegir?: boolean;
  /** Con su propia caja, dentro de una tarjeta o suelta en una hoja; si no, es un renglón. */
  caja?: boolean | 'hoja';
  alPresionar: () => void;
}) {
  const t = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${etiqueta}: ${valor}. Cambiar`}
      onPress={() => {
        hapticos.toque();
        alPresionar();
      }}
      style={({ hovered, pressed }: { pressed: boolean; hovered?: boolean }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 60,
        paddingHorizontal: caja ? 12 : t.esp.lg,
        paddingVertical: 8,
        borderRadius: caja ? t.radio.md : 0,
        backgroundColor:
          hovered || pressed
            ? t.c.superficieAlt
            : caja === 'hoja'
              ? t.c.superficie
              : caja
                ? t.c.fondo
                : 'transparent',
      })}
    >
      <Icono nombre={icono} tamano={22} color={t.c.textoSuave} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto rol="nota" tono="suave" lineas={1}>
          {etiqueta}
        </Texto>
        <Texto rol="etiqueta" tono={sinElegir ? 'suave' : 'normal'} lineas={1}>
          {valor}
        </Texto>
      </View>
      {detalle ? (
        <Texto rol="nota" tono="suave" estilo={{ fontVariant: ['tabular-nums'] }}>
          {detalle}
        </Texto>
      ) : null}
      <Icono nombre="caret-right" tamano={16} color={t.c.textoTenue} peso="bold" />
    </Pressable>
  );
}

/**
 * Un renglón que dice lo elegido y abre la lista al tocarlo. Para lo que casi siempre ya está bien
 * puesto: se lee de un vistazo y no llena la pantalla de opciones.
 */
export function FilaElegir<T extends string>({
  etiqueta,
  vacio,
  icono,
  opciones,
  valor,
  alElegir,
  columnas,
  caja,
}: {
  etiqueta: string;
  /** Lo que se lee cuando no hay nada elegido. */
  vacio: string;
  icono: NombreIcono;
  opciones: readonly OpcionFicha<T>[];
  valor: T | null;
  alElegir: (v: T) => void;
  columnas?: number;
  /** Con su propia caja, dentro de una tarjeta o suelta en una hoja; si no, es un renglón. */
  caja?: boolean | 'hoja';
}) {
  const v = useVentana();
  const [abierta, setAbierta] = useState(false);
  const [busca, setBusca] = useState('');
  const elegida = opciones.find((o) => o.valor === valor);
  const larga = opciones.length > 12;
  const visibles =
    larga && busca.trim()
      ? opciones.filter((o) =>
          sinTildes(`${o.titulo} ${o.detalle ?? ''}`).includes(sinTildes(busca.trim())),
        )
      : opciones;
  const cerrar = () => {
    setAbierta(false);
    setBusca('');
  };
  return (
    <>
      <BotonLista
        etiqueta={etiqueta}
        valor={elegida?.titulo ?? vacio}
        sinElegir={!elegida}
        detalle={elegida?.detalle}
        icono={elegida?.icono ?? icono}
        caja={caja ?? false}
        alPresionar={() => setAbierta(true)}
      />
      <Hoja visible={abierta} alCerrar={cerrar} titulo={etiqueta}>
        {larga ? (
          <Campo
            etiqueta="Buscar"
            value={busca}
            onChangeText={setBusca}
            placeholder="Escribe parte del nombre"
            maxLength={60}
          />
        ) : null}
        {visibles.length === 0 ? (
          <Texto rol="apoyo" tono="suave">
            Nada con ese nombre.
          </Texto>
        ) : null}
        <FichasElegir
          etiqueta={etiqueta}
          opciones={visibles}
          elegidas={valor ? [valor] : []}
          columnas={columnas ?? (v.amplia ? 2 : 1)}
          alElegir={(x) => {
            alElegir(x);
            cerrar();
          }}
        />
      </Hoja>
    </>
  );
}

// ------------------------------------------------------------------ cómo se acomoda

/** Las dos columnas de la pantalla: cabecera, tarjetas y pie las comparten y así se alinean. */
export function DosColumnas({
  izquierda,
  derecha,
  centradas,
  enTarjeta,
  partes = [1, 1],
}: {
  izquierda: ReactNode;
  derecha: ReactNode;
  centradas?: boolean;
  /** Van dentro de una sola tarjeta: cada una cae donde empieza lo de adentro de las de arriba. */
  enTarjeta?: boolean;
  partes?: readonly [number, number];
}) {
  const t = useTema();
  const aire = enTarjeta ? { paddingHorizontal: t.esp.xl } : null;
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: t.esp.xl,
        marginHorizontal: enTarjeta ? -t.esp.xl : 0,
        alignItems: centradas ? 'center' : 'stretch',
      }}
    >
      <View style={[{ flex: partes[0], minWidth: 0 }, aire]}>{izquierda}</View>
      <View style={[{ flex: partes[1], minWidth: 0 }, aire]}>{derecha}</View>
    </View>
  );
}

/** Los apartados de una tarjeta del formulario, separados por una línea. */
export function Apartados({
  children,
  alMedirPrimero,
}: {
  children: ReactNode | ReactNode[];
  alMedirPrimero?: (alto: number) => void;
}) {
  const t = useTema();
  const v = useVentana();
  const visibles = (Array.isArray(children) ? children : [children]).filter(
    (x) => x !== null && x !== undefined && x !== false,
  ) as ReactNode[];
  return (
    <View style={{ flexGrow: 1, paddingHorizontal: v.amplia ? t.esp.xl : t.esp.lg }}>
      {visibles.map((x, k) => (
        <View
          key={k}
          onLayout={
            k === 0 && alMedirPrimero
              ? (e) => alMedirPrimero(e.nativeEvent.layout.height)
              : undefined
          }
          style={{
            gap: t.esp.lg,
            paddingVertical: v.amplia ? 20 : 16,
            borderTopWidth: k > 0 ? 1 : 0,
            borderTopColor: t.c.divisor,
          }}
        >
          {x}
        </View>
      ))}
    </View>
  );
}

/** Una pregunta del formulario con lo que la contesta. */
export function Apartado({
  titulo,
  guia,
  opcional,
  error,
  fin,
  children,
}: {
  /** Sin él, lo pone lo que va dentro. */
  titulo?: string;
  guia?: Guia;
  opcional?: boolean;
  error?: string;
  /** Algo que va en la línea del título, al final. */
  fin?: ReactNode;
  children: ReactNode;
}) {
  const v = useVentana();
  const rotulo = titulo ? (
    <Etiqueta apartado guia={guia} opcional={opcional}>
      {titulo}
    </Etiqueta>
  ) : null;
  return (
    <View style={{ gap: 12 }}>
      {fin && v.amplia ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>{rotulo}</View>
          {fin}
        </View>
      ) : (
        <>
          {rotulo}
          {fin}
        </>
      )}
      {children}
      {error ? (
        <Texto rol="nota" tono="peligro" rolAccesible="alert">
          {error}
        </Texto>
      ) : null}
    </View>
  );
}

/**
 * El pie: qué se va a guardar, dicho en una frase, y el botón. En PC la frase cae bajo la primera
 * columna y el botón bajo la segunda; en el teléfono la frase va encima.
 */
export function PieFormulario({
  titular,
  detalle,
  boton,
  alGuardar,
  cargando,
  deshabilitado,
  error,
  partes,
}: {
  titular: string;
  detalle?: string;
  boton: string;
  alGuardar: () => void;
  cargando?: boolean;
  deshabilitado?: boolean;
  error?: string | null;
  /** El reparto de las columnas de arriba, si no es mitad y mitad. */
  partes?: readonly [number, number];
}) {
  const v = useVentana();
  const frase = (
    <View accessibilityLiveRegion="polite" style={{ minWidth: 0 }}>
      <Texto
        rol={v.grande ? 'cuerpoFuerte' : 'etiqueta'}
        lineas={1}
        estilo={{ fontVariant: ['tabular-nums'] }}
      >
        {titular}
      </Texto>
      {detalle ? (
        <Texto rol="nota" tono="suave" lineas={1}>
          {detalle}
        </Texto>
      ) : null}
    </View>
  );
  const accion = (
    <Boton
      etiqueta={boton}
      ancho
      tamano="lg"
      cargando={cargando}
      deshabilitado={deshabilitado}
      alPresionar={alGuardar}
    />
  );
  return (
    <View style={{ gap: 8 }}>
      <MensajeError>{error}</MensajeError>
      {v.grande ? (
        <DosColumnas centradas enTarjeta partes={partes} izquierda={frase} derecha={accion} />
      ) : (
        <>
          {frase}
          {accion}
        </>
      )}
    </View>
  );
}
