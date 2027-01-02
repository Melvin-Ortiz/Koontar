import { useEffect, useRef, type ComponentRef, type RefObject } from 'react';
import { Platform, type View } from 'react-native';

import { elegirRespiro, type Pieza } from '@/lib/respiro';

/** Más alto que esto ya no es una fila ni un botón: es una tarjeta o un gráfico, y puede seguir. */
const ALTO_FILA = 130;
const TOCABLE = 'button,a,input,textarea,[role=button],[role=link],[role=radio],[role=switch]';

/** Un espacio menor es de dentro de una pieza, no de entre bloques. */
const ENTRE_BLOQUES = 14;

/**
 * Al entrar, ajusta unos píxeles el espacio entre bloques para que el borde de abajo no parta
 * nada por la mitad. Deja de ajustar en cuanto la persona toca o baja: nada se mueve en su mano.
 */
export function useRespiro(
  raiz: RefObject<ComponentRef<typeof View> | null>,
  activo: boolean,
  /** Lo que, al cambiar, vuelve a crear la lista por dentro. */
  forma: string,
) {
  const tocada = useRef(false);
  useEffect(() => {
    if (Platform.OS !== 'web' || !activo || typeof ResizeObserver === 'undefined') return;
    const caja = raiz.current as unknown as HTMLElement | null;
    const contenido = caja?.querySelector<HTMLElement>('[data-testid="contenido"]');
    if (!caja || !contenido) return;
    let dentro = contenido.parentElement ?? caja;
    while (dentro !== caja && !/auto|scroll/.test(getComputedStyle(dentro).overflowY)) {
      dentro = dentro.parentElement ?? caja;
    }
    // Una lista larga lleva su propio desplazamiento debajo de lo que queda fijo arriba.
    const lista = caja.querySelector('[data-testid="lista"]');
    let actual = 0;
    const bases = new WeakMap<HTMLElement, number>();
    let cuadro = 0;
    const vigia = new ResizeObserver(() => {
      if (tocada.current || dentro.scrollTop > 0 || (lista?.scrollTop ?? 0) > 0) return;
      const borde = bordeDe(dentro);
      const { piezas, pilas } = leer(contenido, dentro, borde, bases);
      const nuevo = elegirRespiro({ piezas, borde, actual });
      const falta = pilas.some((p) => p.style.rowGap !== espacio(bases.get(p)! + nuevo));
      if (nuevo === actual && !(nuevo && falta)) return;
      actual = nuevo;
      // Cambiar el alto dentro del propio aviso lo repetiría: se vuelve a mirar en el próximo cuadro.
      vigia.disconnect();
      for (const p of pilas) p.style.rowGap = espacio(bases.get(p)! + nuevo);
      cuadro = requestAnimationFrame(mirar);
    });
    const mirar = () => {
      vigia.observe(contenido);
      vigia.observe(dentro);
      if (lista?.firstElementChild) vigia.observe(lista.firstElementChild);
    };
    const parar = () => {
      tocada.current = true;
    };
    mirar();
    const eventos = ['pointerdown', 'keydown', 'wheel'] as const;
    for (const e of eventos) window.addEventListener(e, parar, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(cuadro);
      vigia.disconnect();
      for (const e of eventos) window.removeEventListener(e, parar, { capture: true });
    };
  }, [raiz, activo, forma]);
}

/** Hasta dónde se ve: el final de la lista o la barra que flota encima. */
function bordeDe(rollo: HTMLElement): number {
  const r = rollo.getBoundingClientRect();
  const barra = document.querySelector('[data-testid="barra"]')?.getBoundingClientRect();
  return (barra?.height ? Math.min(r.bottom, barra.top) : r.bottom) - r.top;
}

const espacio = (px: number) => `${px}px`;

/**
 * Las pilas de bloques que se pueden juntar o separar, y el sitio de cada texto, icono, botón y
 * fila, sin contar la animación con que aparecen.
 */
function leer(
  contenido: HTMLElement,
  rollo: HTMLElement,
  borde: number,
  bases: WeakMap<HTMLElement, number>,
): { piezas: Pieza[]; pilas: HTMLElement[] } {
  const vistos = new Map<HTMLElement, number>([[rollo, 0]]);
  const sitio = (e: HTMLElement): number => {
    const ya = vistos.get(e);
    if (ya !== undefined) return ya;
    const padre = e.offsetParent as HTMLElement | null;
    const y =
      e.offsetTop + (padre && rollo.contains(padre) ? sitio(padre) : -(rollo.offsetTop || 0));
    vistos.set(e, y);
    return y;
  };
  const piezas: Pieza[] = [];
  const pilas: HTMLElement[] = [];
  const poner = (e: HTMLElement, peso: number, antes: number) => {
    const alto = e.offsetHeight;
    if (alto < 8 || e.offsetWidth < 8) return;
    const arriba = sitio(e);
    piezas.push({ arriba, abajo: arriba + alto, antes, peso });
  };
  const hojear = (caja: HTMLElement, antes: number) => {
    for (const e of [caja, ...caja.querySelectorAll<HTMLElement>('*')]) {
      if (e instanceof SVGElement) {
        const padre = e.parentElement;
        if ((e as Element).tagName === 'svg' && padre && padre.offsetHeight <= 64) {
          poner(padre, 3, antes);
        }
      } else if (e.matches(TOCABLE)) {
        if (e.offsetHeight <= ALTO_FILA) poner(e, 2, antes);
      } else if ([...e.childNodes].some((x) => x.nodeType === 3 && x.nodeValue?.trim())) {
        poner(e, 3, antes);
      }
    }
  };
  /** Recorre una pila de arriba abajo; el bloque que toca el borde se abre si también es pila. */
  const recorrer = (pila: HTMLElement, encima: number) => {
    pilas.push(pila);
    let antes = encima;
    let primero = true;
    for (const b of pila.children) {
      if (!(b instanceof HTMLElement) || getComputedStyle(b).position === 'absolute') continue;
      if (!primero) antes += 1;
      primero = false;
      const dentro = pilaDe(b);
      const cruza = sitio(b) < borde && sitio(b) + b.offsetHeight > borde - 60;
      if (dentro && (cruza || antes === encima)) {
        antes = recorrer(dentro, antes);
      } else hojear(b, antes);
      poner(b, 0, antes);
    }
    return antes;
  };
  const pilaDe = (b: HTMLElement): HTMLElement | null => {
    let e = b;
    for (;;) {
      const c = getComputedStyle(e);
      const base = bases.get(e) ?? parseFloat(c.rowGap);
      if (c.flexDirection === 'column' && e.children.length > 1) {
        if (!(base >= ENTRE_BLOQUES)) return null;
        bases.set(e, base);
        return e;
      }
      if (e.children.length !== 1 || !(e.firstElementChild instanceof HTMLElement)) return null;
      e = e.firstElementChild;
    }
  };
  if (!bases.has(contenido))
    bases.set(contenido, parseFloat(getComputedStyle(contenido).rowGap) || 0);
  recorrer(contenido, 0);
  return { piezas, pilas };
}
