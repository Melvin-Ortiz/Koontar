// Lo que no cabe de una vez sale en el mismo sitio, por páginas, y la pantalla no crece. En el
// teléfono se desliza con el dedo y la siguiente asoma cortada en el borde, que es lo que dice que
// hay más; en computadora se pasa con las flechas. En los dos se lee en cuál vas.
import {
  Children,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { Platform, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';

import { cortes, enPartes, paginaDe } from '@/lib/paginas';

import { desvanecer, Pasador } from './componentes';
import { useTema } from './tema';
import { useVentana } from './ventana';

const HUECO = 8;
/** Lo que asoma de la página que sigue, en el teléfono. */
const ASOMA = 34;

/** Fichas iguales en una cuadrícula de alto fijo, que se pasa de lado. */
export function RejillaPaginas<T>({
  items,
  columnas,
  filas,
  elegido,
  que,
  refCaja,
  rol = 'radiogroup',
  etiqueta,
  encabezar,
  titulo,
  pintar,
}: {
  items: readonly T[];
  columnas: number | ((ancho: number) => number);
  filas: number;
  /** Cuál está elegido: su página se abre sola. */
  elegido?: number;
  que: string;
  etiqueta: string;
  rol?: 'radiogroup' | 'none';
  refCaja?: RefObject<ComponentRef<typeof View> | null>;
  /** Dónde van las flechas; si no, arriba a la derecha. */
  encabezar?: (pasador: ReactNode) => ReactNode;
  /** Lo que va en el renglón de las flechas, a la izquierda. */
  titulo?: ReactNode;
  pintar: (x: T, ancho: number) => ReactNode;
}) {
  const t = useTema();
  const v = useVentana();
  const lienzo = useRef<ComponentRef<typeof ScrollView>>(null);
  const [ancho, setAncho] = useState(0);
  const [x, setX] = useState(0);
  const cols = typeof columnas === 'function' ? columnas(ancho) : columnas;
  const partes = enPartes(items, cols * filas);
  const varias = partes.length > 1;
  const pagina0 = Math.max(0, ancho - (varias && !v.amplia ? ASOMA : 0));
  const lado = Math.floor(((pagina0 - HUECO * (cols - 1)) / cols) * 100) / 100;
  const paso = pagina0 + HUECO;
  const fin = varias ? paso * partes.length - HUECO - ancho : 0;
  const alFinal = x >= fin - 4;
  const pagina = alFinal && varias ? partes.length - 1 : Math.round(x / Math.max(1, paso));

  const ir = (p: number, animada = true) =>
    lienzo.current?.scrollTo({
      x: Math.min(fin, paso * Math.max(0, Math.min(partes.length - 1, p))),
      animated: animada && !t.movimientoReducido,
    });
  // Lo elegido no se queda escondido: si está en otra página, se abre en ella.
  const suya = elegido === undefined || elegido < 0 ? 0 : Math.floor(elegido / (cols * filas));
  const abrir = useRef(ir);
  useEffect(() => {
    abrir.current = ir;
  });
  useEffect(() => {
    if (ancho > 0) abrir.current(suya, false);
  }, [suya, ancho, cols, filas]);

  const pasador = <Pasador pagina={pagina} paginas={partes.length} que={que} alIr={ir} />;
  return (
    <View style={{ gap: HUECO }}>
      {encabezar ? (
        encabezar(varias ? pasador : null)
      ) : titulo || varias ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>{titulo}</View>
          {varias ? pasador : null}
        </View>
      ) : null}
      <View ref={refCaja} onLayout={(e) => setAncho(e.nativeEvent.layout.width)}>
        <ScrollView
          ref={lienzo}
          horizontal
          scrollEnabled={varias}
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          snapToInterval={varias ? paso : undefined}
          scrollEventThrottle={32}
          onScroll={(e) => setX(Math.max(0, e.nativeEvent.contentOffset.x))}
          accessibilityRole={rol}
          accessibilityLabel={etiqueta}
          style={[
            { margin: -4, flexGrow: 0 },
            varias && !v.amplia ? desvanecer(x > 4, !alFinal) : null,
            Platform.OS === 'web' && varias
              ? ({
                  scrollSnapType: 'x mandatory',
                  scrollPaddingLeft: 4,
                  scrollPaddingRight: 4,
                } as unknown as ViewStyle)
              : null,
          ]}
          contentContainerStyle={{ padding: 4, gap: HUECO }}
        >
          {partes.map((parte, k) => (
            <View
              key={k}
              style={[
                {
                  width: pagina0,
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignContent: 'flex-start',
                  gap: HUECO,
                },
                Platform.OS === 'web'
                  ? ({
                      scrollSnapAlign: k === partes.length - 1 ? 'end' : 'start',
                    } as unknown as ViewStyle)
                  : null,
              ]}
            >
              {parte.map((y) => pintar(y, lado))}
            </View>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

/** Desde este ancho, un renglón solo deja un vacío en el medio. */
const RENGLON = 420;

/**
 * Renglones uno debajo de otro; cuando la lista ocupa toda la pantalla, de dos en dos. Cada uno
 * trae su línea encima, y la de los primeros queda fuera del recorte.
 */
export function EnDos({ children }: { children: ReactNode }) {
  const t = useTema();
  const hijos = Children.toArray(children);
  return (
    <View style={{ overflow: 'hidden', flexGrow: 1 }}>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignContent: 'stretch',
          columnGap: t.esp.md,
          marginTop: -1,
          flexGrow: 1,
        }}
      >
        {hijos.map((x, k) => (
          <View key={k} style={{ flexGrow: 1, flexBasis: RENGLON, minWidth: 0, maxWidth: '100%' }}>
            {x}
          </View>
        ))}
        {/* Si son impares, el último no se estira. */}
        <View style={{ flexGrow: 1, flexBasis: RENGLON, height: 0 }} />
      </View>
    </View>
  );
}

/** Renglones de una lista, unos cuantos a la vez y siempre del mismo alto. */
export function ListaPaginas<T>({
  items,
  porPagina,
  inicial = 0,
  que,
  hayMas,
  alPedirMas,
  estilo,
  enCaja = true,
  tabla,
  pintar,
  juntos,
}: {
  items: readonly T[];
  porPagina: number;
  /** El que interesa hoy: abre su página, de primero. */
  inicial?: number;
  que: string;
  /** El servidor tiene más: se piden al llegar al final. */
  hayMas?: boolean;
  alPedirMas?: () => void;
  /** Cómo se reparten, si no es uno debajo de otro. */
  estilo?: StyleProp<ViewStyle>;
  /** Va en una sección, de borde a borde: las flechas llevan su margen y su línea. */
  enCaja?: boolean;
  /** Con columnas propias: nunca va de dos en dos. */
  tabla?: boolean;
  /** `primero` y `ultimo`, de los que se ven: el de arriba no lleva línea encima. */
  pintar?: (x: T, primero: boolean, ultimo: boolean) => ReactNode;
  /** Si la página se pinta entera (unas fichas en rejilla) en vez de renglón a renglón. */
  juntos?: (xs: readonly T[]) => ReactNode;
}) {
  const t = useTema();
  const paginas = cortes(items.length, porPagina, inicial, hayMas);
  const suya = paginaDe(paginas, inicial);
  const [elegida, setElegida] = useState<number | null>(null);
  // El de la página más alta a este ancho: las flechas no se mueven de sitio al pasar.
  const [caja, setCaja] = useState({ ancho: 0, alto: 0 });
  const pagina = Math.min(elegida ?? suya, Math.max(0, paginas.length - 1));
  const [desde, hasta] = paginas[pagina] ?? [0, 0];
  const v = useVentana();
  const pagDe = (xs: readonly T[]) =>
    juntos ? (
      juntos(xs)
    ) : v.grande && enCaja && !tabla && !estilo && xs.length > 1 ? (
      <EnDos>{xs.map((x, k) => pintar?.(x, false, k === xs.length - 1))}</EnDos>
    ) : (
      xs.map((x, k) => pintar?.(x, k === 0, k === xs.length - 1))
    );
  // Si cabe entera es una lista corriente: la sección que la lleva reparte su alto como siempre.
  if (paginas.length < 2 && !hayMas && !estilo) return pagDe(items);
  return (
    <View style={{ flexGrow: 1, justifyContent: 'space-between' }}>
      <View style={{ minHeight: paginas.length > 1 ? caja.alto : undefined }}>
        <View
          style={estilo}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            setCaja((c) =>
              c.ancho !== width
                ? { ancho: width, alto: height }
                : height > c.alto
                  ? { ancho: width, alto: height }
                  : c,
            );
          }}
        >
          {pagDe(items.slice(desde, hasta))}
        </View>
      </View>
      {paginas.length > 1 || hayMas ? (
        <View
          style={[
            { flexDirection: 'row', justifyContent: 'flex-end' },
            enCaja
              ? {
                  paddingHorizontal: t.esp.lg,
                  paddingVertical: 10,
                  borderTopWidth: 1,
                  borderTopColor: t.c.divisor,
                }
              : { paddingTop: t.esp.sm },
          ]}
        >
          <Pasador
            pagina={pagina}
            paginas={paginas.length}
            que={que}
            hayMas={hayMas}
            lectura={`${desde + 1} a ${hasta}${hayMas ? '' : ` de ${items.length}`}`}
            alIr={(p) => {
              if (p >= paginas.length - 1 && hayMas) alPedirMas?.();
              // Si todavía no llegó, se pasa sola cuando llegue.
              setElegida(p);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}
