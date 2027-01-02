// Elegir de una lista sin llenar la pantalla de botones: un campo que enseña lo elegido y abre su
// lista. En lo ancho sale pegada al campo; en el teléfono, en una hoja. Con muchas, se busca.
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, View } from 'react-native';

import { sinTildes } from '@/lib/nombres';

import { Avatar, Campo, Etiqueta, PieCampo, Texto, type Exigencia } from './componentes';
import { useEscape } from './escape';
import { Hoja } from './estructura';
import { hapticos } from './hapticos';
import { Icono, type NombreIcono } from './iconos';
import { useTema } from './tema';
import { useVentana } from './ventana';

export type OpcionLista<T extends string> = {
  valor: T;
  titulo: string;
  /** El dato que ayuda a elegir: un saldo, cuánto debe, qué es. */
  detalle?: string;
  icono?: NombreIcono;
  /** Es una persona: va con sus iniciales. */
  persona?: boolean;
  /** Lo que se oye, si dice más que el título. */
  lectura?: string;
  /** El rótulo bajo el que va. Las de un mismo grupo vienen seguidas. */
  grupo?: string;
};

/** Con más de estas aparece el buscador. */
const SE_BUSCA = 8;
const RENGLON = 48;

type Lista<T extends string> = {
  etiqueta: string;
  opciones: readonly OpcionLista<T>[];
  elegidas: readonly T[];
  alElegir: (v: T) => void;
};

/** Con ratón se puede empezar a escribir de una vez; con el dedo, el teclado taparía la lista. */
const conRaton = () =>
  Platform.OS === 'web' &&
  typeof window !== 'undefined' &&
  !window.matchMedia?.('(pointer: coarse)').matches;

/** Los renglones, con su buscador si son muchos. Las flechas y Enter también eligen. */
export function ListaOpciones<T extends string>({
  etiqueta,
  opciones,
  elegidas,
  alElegir,
  varias,
  alto,
}: Lista<T> & {
  varias?: boolean;
  /** Lo más que puede medir antes de rodar por dentro. Sin esto, rueda lo que la contiene. */
  alto?: number;
}) {
  const t = useTema();
  const [busca, setBusca] = useState('');
  const seBusca = opciones.length > SE_BUSCA;
  const q = sinTildes(busca.trim());
  const visibles = q
    ? opciones.filter((o) => sinTildes(`${o.titulo} ${o.detalle ?? ''}`).includes(q))
    : opciones;
  const [sobre, setSobre] = useState(() =>
    Math.max(
      0,
      opciones.findIndex((o) => elegidas.includes(o.valor)),
    ),
  );
  const aqui = Math.min(sobre, visibles.length - 1);
  const filas = useRef(new Map<T, ComponentRef<typeof View>>());
  const [conTeclado, setConTeclado] = useState(false);

  const ahora = useRef({ visibles, aqui, alElegir });
  useEffect(() => {
    ahora.current = { visibles, aqui, alElegir };
  });
  const verla = (k: number) => {
    const o = ahora.current.visibles[k];
    const nodo = o && (filas.current.get(o.valor) as unknown as HTMLElement | undefined);
    nodo?.scrollIntoView?.({ block: 'nearest' });
  };
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    verla(ahora.current.aqui);
    const tecla = (e: KeyboardEvent) => {
      const { visibles: v, aqui: a, alElegir: elegir } = ahora.current;
      if (v.length === 0) return;
      const paso = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (paso) {
        e.preventDefault();
        const k = (a + paso + v.length) % v.length;
        setConTeclado(true);
        setSobre(k);
        verla(k);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        elegir(v[a]!.valor);
      }
    };
    window.addEventListener('keydown', tecla, true);
    return () => window.removeEventListener('keydown', tecla, true);
  }, []);

  const renglones = (
    <View
      role={'listbox' as never}
      aria-label={etiqueta}
      {...({ 'aria-multiselectable': varias || undefined } as object)}
    >
      {visibles.map((o, k) => {
        const activa = elegidas.includes(o.valor);
        const grupo = o.grupo && o.grupo !== visibles[k - 1]?.grupo ? o.grupo : null;
        return (
          <View key={o.valor}>
            {grupo ? (
              <View style={{ paddingHorizontal: 12, paddingTop: k > 0 ? 14 : 8, paddingBottom: 4 }}>
                <Texto rol="nota" tono="suave">
                  {grupo}
                </Texto>
              </View>
            ) : null}
            <Pressable
              ref={(n) => {
                if (n) filas.current.set(o.valor, n);
                else filas.current.delete(o.valor);
              }}
              role="option"
              aria-selected={activa}
              accessibilityLabel={[o.lectura ?? o.titulo, o.detalle].filter(Boolean).join(', ')}
              // Con el buscador delante, Tab no recorre cien renglones: se baja con las flechas.
              tabIndex={k === aqui ? 0 : -1}
              onHoverIn={() => {
                setConTeclado(false);
                setSobre(k);
              }}
              onPress={() => {
                hapticos.toque();
                alElegir(o.valor);
              }}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
                minHeight: RENGLON,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: t.radio.sm,
                backgroundColor: activa
                  ? t.c.primarioSuave
                  : pressed || hovered || (conTeclado && k === aqui)
                    ? t.c.superficieAlt
                    : 'transparent',
              })}
            >
              {o.persona ? (
                <Avatar nombre={o.titulo} tamano={30} />
              ) : o.icono ? (
                <Icono
                  nombre={o.icono}
                  tamano={20}
                  color={activa ? t.c.primario : t.c.textoSuave}
                />
              ) : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Texto rol="etiqueta" lineas={2}>
                  {o.titulo}
                </Texto>
              </View>
              {o.detalle ? (
                <View style={{ flexShrink: 0, maxWidth: '55%' }}>
                  <Texto rol="nota" tono="suave" estilo={{ fontVariant: ['tabular-nums'] }}>
                    {o.detalle}
                  </Texto>
                </View>
              ) : null}
              <View style={{ width: 18 }}>
                {activa ? (
                  <Icono nombre="check" tamano={18} color={t.c.primario} peso="bold" />
                ) : null}
              </View>
            </Pressable>
          </View>
        );
      })}
      {visibles.length === 0 ? (
        <View style={{ padding: 12 }}>
          <Texto rol="apoyo" tono="suave">
            Nada con ese nombre.
          </Texto>
        </View>
      ) : null}
    </View>
  );
  return (
    <View style={{ gap: 6 }}>
      {seBusca ? (
        <Campo
          etiqueta={`Buscar en ${etiqueta.toLowerCase()}`}
          sinEtiqueta
          icono="search"
          placeholder="Buscar"
          value={busca}
          onChangeText={(x) => {
            setBusca(x);
            setSobre(0);
          }}
          autoCorrect={false}
          maxLength={60}
        />
      ) : null}
      {alto === undefined ? (
        renglones
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          style={{ maxHeight: Math.max(RENGLON * 2, alto - (seBusca ? 62 : 0)) }}
        >
          {renglones}
        </ScrollView>
      )}
    </View>
  );
}

/** Al abrir, el teclado entra en el buscador; sin buscador o con el dedo, en lo elegido. */
function enfocarLista(caja: ComponentRef<typeof View> | null) {
  if (!caja || Platform.OS !== 'web') return;
  const nodo = caja as unknown as HTMLElement;
  // Después del Modal, que al activarse lleva el teclado a lo primero que encuentra.
  setTimeout(() => {
    const buscador = conRaton() ? nodo.querySelector<HTMLElement>('input') : null;
    (buscador ?? nodo.querySelector<HTMLElement>('[role=option][tabindex="0"]'))?.focus({
      preventScroll: true,
    });
  }, 60);
}

/** Lo que abre la lista lo dibuja quien la usa: un campo, un renglón o un botón. */
export function AbreLista<T extends string>({
  etiqueta,
  opciones,
  elegidas,
  alElegir,
  varias,
  children,
}: Lista<T> & {
  /** Se pueden marcar varias: la lista sigue abierta. */
  varias?: boolean;
  children: (abrir: () => void, abierta: boolean) => ReactNode;
}) {
  const t = useTema();
  const v = useVentana();
  const [ancla, setAncla] = useState<ComponentRef<typeof View> | null>(null);
  const [caja, setCaja] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [hoja, setHoja] = useState(false);
  const cerrar = () => {
    setCaja(null);
    setHoja(false);
    // El teclado sigue donde estaba: en el campo que abrió la lista.
    if (caja && Platform.OS === 'web')
      setTimeout(() => {
        const nodo = ancla as unknown as HTMLElement | null;
        nodo?.querySelector<HTMLElement>('[role=combobox],[role=button],button')?.focus();
      }, 0);
  };
  const abrir = () => {
    if (!v.amplia) return setHoja(true);
    ancla?.measureInWindow((x, y, w, h) => setCaja({ x, y, w, h }));
  };
  useEscape(!!caja, cerrar);
  // Si cambia el tamaño de la ventana, el campo ya no está donde se midió.
  const [medida, setMedida] = useState(v.ancho);
  if (medida !== v.ancho) {
    setMedida(v.ancho);
    setCaja(null);
  }
  const lista = (alto?: number) => (
    <ListaOpciones
      etiqueta={etiqueta}
      opciones={opciones}
      elegidas={elegidas}
      varias={varias}
      alto={alto}
      alElegir={(x) => {
        alElegir(x);
        if (!varias) cerrar();
      }}
    />
  );
  const AIRE = 12;
  const grupos = new Set(opciones.map((o) => o.grupo).filter(Boolean)).size;
  const quiere = Math.min(
    400,
    opciones.length * RENGLON + grupos * 36 + (opciones.length > SE_BUSCA ? 62 : 0) + 18,
  );
  const abajo = caja ? v.alto - (caja.y + caja.h) - AIRE - 6 : 0;
  const arriba = caja ? caja.y - AIRE - 6 : 0;
  const haciaAbajo = abajo >= Math.min(quiere, 270) || abajo >= arriba;
  const alto = Math.min(quiere, haciaAbajo ? abajo : arriba);
  const ancho = caja ? Math.min(Math.max(caja.w, 300), v.ancho - AIRE * 2) : 0;
  return (
    <>
      <View ref={setAncla} collapsable={false}>
        {children(abrir, !!caja || hoja)}
      </View>
      {caja ? (
        <Modal visible transparent animationType="none" onRequestClose={cerrar}>
          <Pressable
            accessibilityLabel="Cerrar la lista"
            tabIndex={-1}
            onPress={cerrar}
            style={{ position: 'absolute', inset: 0, cursor: 'auto' }}
          />
          <View
            ref={enfocarLista}
            style={{
              position: 'absolute',
              left: Math.max(AIRE, Math.min(caja.x, v.ancho - ancho - AIRE)),
              width: ancho,
              ...(haciaAbajo ? { top: caja.y + caja.h + 6 } : { bottom: v.alto - caja.y + 6 }),
              maxHeight: alto,
              padding: 6,
              borderRadius: t.radio.lg,
              borderWidth: 1,
              borderColor: t.c.borde,
              backgroundColor: t.c.elevada,
              boxShadow: t.sombra.hoja,
            }}
          >
            {lista(alto - 14)}
          </View>
        </Modal>
      ) : null}
      <Hoja visible={hoja} alCerrar={cerrar} titulo={etiqueta}>
        {lista()}
      </Hoja>
    </>
  );
}

/** El campo: se ve como los demás del formulario, con lo elegido dentro. */
export function Desplegable<T extends string>({
  etiqueta,
  vacio,
  icono,
  opciones,
  valor,
  alElegir,
  quitar,
  error,
  ayuda,
  lista,
  ...exigencia
}: Exigencia & {
  etiqueta: string;
  /** Lo que se lee cuando no hay nada elegido. */
  vacio: string;
  icono?: NombreIcono;
  opciones: readonly OpcionLista<T>[];
  valor: T | null;
  alElegir: (v: T) => void;
  /** Se puede dejar sin nada: así se llama esa opción, y va primero. */
  quitar?: { titulo: string; alQuitar: () => void };
  error?: string;
  ayuda?: string;
  /** El nombre de la lista al abrirla, si dice más que la etiqueta. */
  lista?: string;
}) {
  const elegida = opciones.find((o) => o.valor === valor);
  const NADA = '' as T;
  return (
    <CampoLista
      etiqueta={etiqueta}
      lista={lista}
      opciones={quitar ? [{ valor: NADA, titulo: quitar.titulo }, ...opciones] : opciones}
      elegidas={elegida ? [elegida.valor] : quitar ? [NADA] : []}
      alElegir={(x) => (x === NADA && quitar ? quitar.alQuitar() : alElegir(x))}
      texto={elegida?.titulo ?? vacio}
      sinElegir={!elegida}
      detalle={elegida?.detalle}
      icono={elegida?.icono ?? icono}
      error={error}
      ayuda={ayuda}
      {...exigencia}
    />
  );
}

/** El mismo campo cuando se pueden marcar varias. */
export function DesplegableVarias<T extends string>({
  etiqueta,
  vacio,
  icono,
  opciones,
  elegidas,
  alAlternar,
  ...resto
}: Exigencia & {
  etiqueta: string;
  vacio: string;
  icono?: NombreIcono;
  opciones: readonly OpcionLista<T>[];
  elegidas: readonly T[];
  alAlternar: (v: T) => void;
}) {
  const suyas = opciones.filter((o) => elegidas.includes(o.valor));
  return (
    <CampoLista
      etiqueta={etiqueta}
      opciones={opciones}
      elegidas={elegidas}
      varias
      alElegir={alAlternar}
      texto={suyas.length > 0 ? suyas.map((o) => o.titulo).join(', ') : vacio}
      sinElegir={suyas.length === 0}
      icono={suyas.length === 1 ? (suyas[0]!.icono ?? icono) : icono}
      {...resto}
    />
  );
}

function CampoLista<T extends string>({
  etiqueta,
  lista,
  texto,
  sinElegir,
  detalle,
  icono,
  error,
  ayuda,
  varias,
  obligatorio,
  opcional,
  guia,
  ...resto
}: Lista<T> &
  Exigencia & {
    lista?: string;
    texto: string;
    sinElegir: boolean;
    detalle?: string;
    icono?: NombreIcono;
    error?: string;
    ayuda?: string;
    varias?: boolean;
  }) {
  const t = useTema();
  const [ancho, setAncho] = useState(0);
  return (
    <View style={{ gap: 6 }}>
      <Etiqueta obligatorio={obligatorio} opcional={opcional} guia={guia} listo={!sinElegir}>
        {etiqueta}
      </Etiqueta>
      <AbreLista {...resto} etiqueta={lista ?? etiqueta} varias={varias}>
        {(abrir, abierta) => (
          <Pressable
            role={'combobox' as never}
            aria-expanded={abierta}
            {...({
              'aria-haspopup': 'listbox',
              'aria-invalid': error ? true : undefined,
            } as object)}
            accessibilityLabel={`${etiqueta}: ${[texto, detalle].filter(Boolean).join(', ')}`}
            accessibilityHint="Abre la lista"
            onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
            onPress={() => {
              hapticos.toque();
              abrir();
            }}
            {...(Platform.OS === 'web'
              ? ({
                  // Como el de siempre: con la flecha también se abre.
                  onKeyDown: (e: { key: string; preventDefault: () => void }) => {
                    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
                    e.preventDefault();
                    abrir();
                  },
                } as object)
              : null)}
            style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({
              minHeight: 56,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              paddingHorizontal: abierta ? 15 : 16,
              borderRadius: t.radio.md,
              borderWidth: abierta ? 2 : 1,
              borderColor: error ? t.c.peligro : abierta ? t.c.foco : t.c.bordeFuerte,
              backgroundColor: hovered && !abierta ? t.c.superficieAlt : t.c.superficie,
            })}
          >
            {icono ? <Icono nombre={icono} tamano={20} color={t.c.textoSuave} /> : null}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Texto tono={sinElegir ? 'tenue' : 'normal'} lineas={1}>
                {texto}
              </Texto>
            </View>
            {detalle && ancho >= 320 ? (
              <Texto rol="nota" tono="suave" estilo={{ fontVariant: ['tabular-nums'] }}>
                {detalle}
              </Texto>
            ) : null}
            <Icono nombre="caret-down" tamano={16} color={t.c.textoTenue} peso="bold" />
          </Pressable>
        )}
      </AbreLista>
      <PieCampo error={error} ayuda={ayuda} />
    </View>
  );
}

/** Dos campos cortos en el mismo renglón, donde caben. */
export function DosCampos({ children }: { children: [ReactNode, ReactNode] }) {
  const t = useTema();
  const v = useVentana();
  if (!v.amplia) return children;
  return (
    <View style={{ flexDirection: 'row', gap: t.esp.md, alignItems: 'flex-start' }}>
      {children.map((c, k) => (
        <View key={k} style={{ flex: 1, minWidth: 0 }}>
          {c}
        </View>
      ))}
    </View>
  );
}
