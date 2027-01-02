// Las cifras de una tarjeta, en columnas. Si no caben enteras, las grandes se acortan (RD$ 1.2 M)
// y con un toque se ven completas; el lector de pantalla siempre dice el monto entero.
import { acortarMonto } from '@koontar/core';
import {
  Children,
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Platform, Text, View } from 'react-native';

import { hapticos } from './hapticos';
import { useTema } from './tema';

type Ctx = { corto: boolean; anotar: (id: string, ancho: number | null) => void };
const Contexto = createContext<Ctx | null>(null);

let lienzo: CanvasRenderingContext2D | null | undefined;
/** Lo que mide un texto en una línea. En el teléfono sin navegador, un cálculo por letra. */
function anchoDe(texto: string, tamano: number, familia?: string, peso?: string | number): number {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    lienzo ??= document.createElement('canvas').getContext('2d');
    if (lienzo) {
      lienzo.font = `${peso ?? 600} ${tamano}px ${familia ?? 'sans-serif'}`;
      return Math.ceil(lienzo.measureText(texto).width) + 1;
    }
  }
  return Math.ceil(texto.length * tamano * 0.53);
}

/**
 * Lo que toca enseñar de un monto dentro de un `Reparto`: entero, o corto si la fila va apretada.
 * `peor` es el texto más largo que puede salir ahí: en un gráfico, así no salta al mover el dedo.
 */
export function useCorto(
  texto: string,
  letra: { fontSize?: number; fontFamily?: string; fontWeight?: string | number },
  peor = texto,
): string {
  const id = useId();
  const ctx = useContext(Contexto);
  const anotar = ctx?.anotar;
  const { fontSize = 17, fontFamily, fontWeight } = letra;
  useEffect(() => {
    if (!anotar) return;
    anotar(id, anchoDe(peor, fontSize, fontFamily, fontWeight));
    return () => anotar(id, null);
  }, [anotar, id, peor, fontSize, fontFamily, fontWeight]);
  return ctx?.corto ? acortarMonto(texto) : texto;
}

/** Con menos de esto, cuatro cifras no caben cómodas en una fila. */
const CUATRO = 520;

/**
 * Cifras una al lado de la otra, en columnas iguales que llenan la tarjeta. Una cifra nunca se
 * parte ni se sale: se acorta y, si ni así cabe, baja a otra fila.
 */
export function Reparto({
  children,
  separa,
  entre,
}: {
  children: ReactNode;
  /** Entre columnas. */
  separa?: number;
  /** Entre filas, si alguna baja. */
  entre?: number;
}) {
  const t = useTema();
  const hijos = Children.toArray(children);
  const hueco = separa ?? t.esp.lg;
  const [ancho, setAncho] = useState(0);
  // Cuatro que no caben en una fila van de dos en dos: tres y una sola se ven descuadradas.
  const n = hijos.length === 4 && ancho > 0 && ancho < CUATRO ? 2 : Math.min(hijos.length, 4);
  const [piden, setPiden] = useState<Readonly<Record<string, number>>>({});
  const [enteros, setEnteros] = useState(false);
  const anchos = Object.values(piden);
  // Hasta tres van en una fila; cuatro o más, al menos de dos en dos.
  const falta =
    hijos.length <= 3
      ? anchos.reduce((a, b) => a + b, 0) +
        // Lo que no es un monto ("10 de 48") también ocupa.
        Math.max(0, hijos.length - anchos.length) * 48 +
        hueco * (hijos.length - 1)
      : Math.max(0, ...anchos) * 2 + hueco;
  const aprieta = ancho > 0 && falta > ancho;
  const ctx = useMemo<Ctx>(
    () => ({
      corto: aprieta && !enteros,
      anotar: (id, w) =>
        setPiden((p) => {
          if (w === null) {
            if (!(id in p)) return p;
            const { [id]: _, ...resto } = p;
            return resto;
          }
          return p[id] === w ? p : { ...p, [id]: w };
        }),
    }),
    [aprieta, enteros],
  );
  const alternar = () => {
    hapticos.toque();
    setEnteros(!enteros);
  };
  const caja = {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: hueco,
    rowGap: entre ?? t.esp.lg,
  } as const;
  const columnas = hijos.map((x, k) => (
    <View
      key={k}
      style={{
        flexGrow: 1,
        flexShrink: 1,
        maxWidth: '100%',
        // En la web la columna mide al menos lo que su cifra; en el teléfono, lo que ocupa.
        ...(Platform.OS === 'web'
          ? {
              flexBasis: `${Math.floor(100 / n) - (n === 2 ? 12 : 5)}%`,
              minWidth: 'min-content' as never,
            }
          : { flexBasis: 'auto', minWidth: n > 2 ? 80 : 128 }),
      }}
    >
      {x}
    </View>
  ));
  return (
    <Contexto.Provider value={ctx}>
      {/* Siempre la misma caja: si cambiara de tipo, las cifras se montarían de nuevo sin parar. */}
      <View
        onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
        style={caja}
        {...((aprieta
          ? {
              accessibilityRole: 'button' as const,
              accessibilityHint: enteros ? 'Acorta los montos' : 'Muestra los montos completos',
              tabIndex: 0 as const,
              onStartShouldSetResponder: () => true,
              onResponderRelease: alternar,
              onKeyDown: (e: { key: string }) => {
                if (e.key === 'Enter') alternar();
              },
            }
          : null) as object)}
      >
        {columnas}
      </View>
    </Contexto.Provider>
  );
}

/** Un monto ya escrito, dentro de un `Reparto`: se acorta si la fila va apretada. */
export function CifraTexto({
  valor,
  peor,
  color,
}: {
  valor: string;
  peor?: string;
  color?: string;
}) {
  const t = useTema();
  const letra = t.texto('cifra');
  const texto = useCorto(valor, letra as { fontSize?: number; fontFamily?: string }, peor);
  return (
    <Text
      accessibilityLabel={valor}
      numberOfLines={1}
      style={[letra, { color: color ?? t.c.texto }]}
    >
      {texto}
    </Text>
  );
}

/** Una línea con montos ("RD$ 118,464,000 de RD$ 370,200,000"): se acortan solo si no cabe. */
export function LineaMontos({ texto, color }: { texto: string; color?: string }) {
  const t = useTema();
  const letra = t.texto('nota');
  const { fontSize = 13, fontFamily } = letra as { fontSize?: number; fontFamily?: string };
  const [ancho, setAncho] = useState(0);
  const cabe = ancho === 0 || anchoDe(texto, fontSize, fontFamily, 500) <= ancho;
  return (
    <View onLayout={(e) => setAncho(e.nativeEvent.layout.width)} style={{ alignSelf: 'stretch' }}>
      <Text
        accessibilityLabel={texto}
        numberOfLines={cabe ? 1 : 2}
        style={[letra, { color: color ?? t.c.textoTenue }]}
      >
        {/* "RD$ 22.2 M de 24 M": la moneda ya se dijo. */}
        {cabe ? texto : acortarMonto(texto).replace(/ de [^\d\s-]+\s?(?=\d)/g, ' de ')}
      </Text>
    </View>
  );
}
