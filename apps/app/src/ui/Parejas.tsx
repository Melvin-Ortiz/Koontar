import {
  Children,
  Fragment,
  isValidElement,
  useLayoutEffect,
  useRef,
  type ComponentRef,
  type ReactNode,
} from 'react';
import { Platform, View } from 'react-native';

import {
  cuadran,
  cuerpo,
  emparejar,
  estirar,
  type BloqueMedido,
  type FilaPareja,
} from '@/lib/parejas';

import { ContextoCrece } from './crece';
import { useTema } from './tema';

/** Lo que cambia justo después de tocar algo no reordena la pantalla: solo la acomoda. */
const RECIEN_TOCADA = 1500;
/** Una nota de una línea, dos con letra grande. */
const NOTA_CORTA = 48;

/**
 * Dos columnas de bloques alineadas por filas: lo que queda lado a lado empieza y termina a la
 * misma altura, y lo que sobra de una columna va debajo, a todo el ancho. Cada bloque es un
 * elemento de la lista; los vacíos se saltan.
 */
export function Parejas({
  izquierda,
  derecha,
  partes = [7, 5],
  minimoDerecha = 0,
  quieta,
}: {
  izquierda: ReactNode[];
  derecha: ReactNode[];
  /** Cuánto del ancho le toca a cada columna. */
  partes?: [number, number];
  minimoDerecha?: number;
  /** Con preguntas que se abren: al abrir una, lo de al lado no se estira. */
  quieta?: boolean;
}) {
  const t = useTema();
  const hueco = t.esp.xl;
  const raiz = useRef<ComponentRef<typeof View>>(null);
  useAlinear(raiz, hueco, !!quieta);
  const columna = (bloques: ReactNode[], de = ''): ReactNode[] =>
    bloques.flatMap((b, k): ReactNode[] => {
      if (b === null || b === undefined || typeof b === 'boolean') return [];
      const clave = `${de}${k}`;
      // Varios bloques juntos en un fragmento siguen siendo varios.
      if (isValidElement<{ children?: ReactNode }>(b) && b.type === Fragment) {
        const suyos: ReactNode[] = [];
        Children.forEach(b.props.children, (x) => suyos.push(x));
        return columna(suyos, `${clave}.`);
      }
      return [
        <View key={clave} style={{ minWidth: 0 }}>
          {b}
        </View>,
      ];
    });
  return (
    <ContextoCrece.Provider value="bloque">
      <View ref={raiz} style={{ flexDirection: 'row', gap: hueco, alignItems: 'flex-start' }}>
        <View style={{ flex: partes[0], minWidth: 0, gap: hueco }}>{columna(izquierda)}</View>
        <View style={{ flex: partes[1], minWidth: minimoDerecha, gap: hueco }}>
          {columna(derecha)}
        </View>
      </View>
    </ContextoCrece.Provider>
  );
}

/** Lo que ocupa la nota al pie de un bloque, si es corta; una larga cuenta como parte de él. */
function notaDebajo(bloque: HTMLElement): number {
  const nota = [...bloque.querySelectorAll<HTMLElement>('[data-cola]')].at(-1);
  const caja = nota?.previousElementSibling;
  if (!nota || !caja) return 0;
  const abajo = (e: Element) => e.getBoundingClientRect().bottom;
  if (Math.abs(abajo(nota) - abajo(bloque)) > 1.5) return 0;
  const alto = abajo(nota) - abajo(caja);
  return alto <= NOTA_CORTA || nota.dataset.cola === 'siempre' ? alto : 0;
}

function useAlinear(
  raiz: { current: ComponentRef<typeof View> | null },
  hueco: number,
  quieta: boolean,
) {
  useLayoutEffect(() => {
    const caja = raiz.current as unknown as HTMLElement | null;
    if (Platform.OS !== 'web' || !caja || typeof MutationObserver === 'undefined') return;
    let tocada = -Infinity;
    let antes: { clave: string; filas: FilaPareja[]; extra: number[][] } | null = null;

    const alinear = () => {
      const lados = ([...caja.children] as HTMLElement[]).map(
        (c) => [...c.children] as HTMLElement[],
      );
      // Primero cada bloque a su tamaño natural; todo pasa antes de pintar, así que no se ve.
      for (const b of lados.flat()) {
        b.style.minHeight = '';
        b.style.width = '';
        b.style.marginLeft = '';
        b.style.marginBottom = '';
        b.style.display = '';
      }
      const bloques = lados.map((l) =>
        l.filter((b) => {
          const hay = b.offsetHeight > 0;
          // Un bloque que no dibujó nada no deja su espacio.
          if (!hay) b.style.display = 'none';
          return hay;
        }),
      );
      const medidas = bloques.map((l) =>
        l.map((b): BloqueMedido => {
          return {
            alto: parseFloat(getComputedStyle(b).height) || b.offsetHeight,
            estira: !!b.querySelector(':scope > [data-crece]'),
            cola: notaDebajo(b),
          };
        }),
      );
      const [izq, der] = [medidas[0] ?? [], medidas[1] ?? []];
      const clave = `${izq.length}|${der.length}|${caja.clientWidth}`;
      const sigue =
        antes?.clave === clave &&
        (quieta
          ? tocada > 0
          : performance.now() - tocada < RECIEN_TOCADA && cuadran(antes.filas, izq, der, hueco));
      const filas = sigue ? antes!.filas : emparejar(izq, der, hueco);
      const extra = [izq.map(() => 0), der.map(() => 0)];
      const ancho = caja.clientWidth;
      const inicioDer = ancho - ((caja.children[1] as HTMLElement | undefined)?.offsetWidth ?? 0);

      for (const f of filas) {
        const tramos = [f.izquierda, f.derecha] as const;
        const solo = tramos.findIndex(([a, b]) => a === b);
        if (solo >= 0) {
          // Sin pareja: a todo el ancho.
          const lado = 1 - solo;
          for (let k = tramos[lado]![0]; k < tramos[lado]![1]; k++) {
            const b = bloques[lado]![k]!;
            b.style.width = `${ancho}px`;
            if (lado === 1) b.style.marginLeft = `${-inicioDer}px`;
          }
          continue;
        }
        const de = tramos.map(([a, b], lado) => medidas[lado]!.slice(a, b));
        const colas = de.map((l) => l.at(-1)?.cola ?? 0);
        const meta = Math.max(...de.map((l) => cuerpo(l, hueco)));
        const total = meta + Math.max(...colas);
        tramos.forEach(([a, b], lado) => {
          const tope = quieta && sigue ? antes!.extra[lado]!.slice(a, b) : undefined;
          const r = estirar(de[lado]!, meta + colas[lado]!, hueco, tope);
          r.altos.forEach((alto, k) => {
            const elemento = bloques[lado]![a + k]!;
            const suyo = de[lado]![k]!.alto;
            extra[lado]![a + k] = alto - suyo;
            if (alto - suyo > 0.5) elemento.style.minHeight = `${alto}px`;
          });
          const abajo = r.hueco + total - meta - colas[lado]!;
          if (abajo > 0.5) bloques[lado]![b - 1]!.style.marginBottom = `${abajo}px`;
        });
      }
      antes = { clave, filas, extra: sigue && quieta ? antes!.extra : extra };
    };

    alinear();
    const cambios = new MutationObserver(alinear);
    cambios.observe(caja, { childList: true, characterData: true, subtree: true });
    let ancho = caja.clientWidth;
    const tamano = new ResizeObserver(() => {
      if (caja.clientWidth === ancho) return;
      ancho = caja.clientWidth;
      alinear();
    });
    tamano.observe(caja);
    void document.fonts?.ready.then(() => caja.isConnected && alinear());
    const tocar = () => {
      tocada = performance.now();
    };
    caja.addEventListener('pointerdown', tocar, { capture: true, passive: true });
    caja.addEventListener('keydown', tocar, { capture: true, passive: true });
    return () => {
      cambios.disconnect();
      tamano.disconnect();
      caja.removeEventListener('pointerdown', tocar, { capture: true });
      caja.removeEventListener('keydown', tocar, { capture: true });
    };
  }, [raiz, hueco, quieta]);
}
