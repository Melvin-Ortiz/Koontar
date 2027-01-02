import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentRef,
  type RefObject,
} from 'react';
import type { View } from 'react-native';

import { repartirHasta, type Reparto } from '@/lib/primeraVista';

import { useTema } from './tema';
import { useTeclado, useVentana } from './ventana';

export type RefVista = RefObject<ComponentRef<typeof View> | null>;

/** Lo que mide la banda de «Sin internet» cuando sale encima de la pantalla. */
export const AltoBanda = createContext(0);

interface Caja {
  top: number;
  bottom: number;
  height: number;
}

const medir = (r: RefVista): Caja | null =>
  (
    r.current as unknown as { getBoundingClientRect?: () => Caja } | null
  )?.getBoundingClientRect?.() ?? null;

/**
 * Lo que se ve al entrar en una pantalla con teclado propio cabe entero: se mide el sitio que
 * queda hasta el botón de abajo y se reparte entre las teclas y las filas de fichas. Se mide antes
 * de pintar, así nada salta. `depende` son los datos que cambian lo que hay encima o en medio.
 */
export function usePrimeraVista(fichas: number, depende: string) {
  const t = useTema();
  const v = useVentana();
  const ins = useSafeAreaInsets();
  const escribe = useTeclado();
  const banda = useContext(AltoBanda);
  const telefono = v.clase === 'telefono';
  // El tamaño para el que lo de arriba ya se juntó: con otro tamaño se vuelve a probar.
  const medida = `${v.ancho}x${v.alto}x${t.escalaLetra}`;
  const [junta, setJunta] = useState('');
  const apretada = telefono && junta === medida;
  const refInicio: RefVista = useRef(null);
  const refTeclado: RefVista = useRef(null);
  const refRejilla: RefVista = useRef(null);
  const refFin: RefVista = useRef(null);
  const refCuenta: RefVista = useRef(null);
  const refFecha: RefVista = useRef(null);
  const refPie: RefVista = useRef(null);
  const [reparto, setReparto] = useState<Reparto | null>(null);
  const aire = reparto?.aire ?? 0;
  useLayoutEffect(() => {
    // Con el teclado del equipo abierto la ventana es otra: se queda como estaba.
    if (!telefono || escribe) return;
    const [a, b, g, f] = [medir(refInicio), medir(refTeclado), medir(refRejilla), medir(refPie)];
    // Sin fichas, lo último que se ve lo marca `refFin`.
    const d = g ?? medir(refFin);
    if (!a || !b || !d || !f) return;
    // El aire que ya se puso alrededor del monto no cuenta: se vuelve a repartir.
    const encima = banda + t.esp.lg + ins.top + (b.top - a.top) - aire;
    const nuevo = repartirHasta(
      {
        libre: f.top - encima,
        enMedio: d.bottom - b.bottom - (g?.height ?? 0),
        fichas,
        renglon: Number(t.texto('nota').lineHeight),
      },
      [refCuenta, refFecha].map((r) => (medir(r)?.bottom ?? 0) - d.bottom),
    );
    setReparto((x) => (JSON.stringify(x) === JSON.stringify(nuevo) ? x : nuevo));
    if (nuevo.corto) setJunta(medida);
  }, [telefono, escribe, medida, banda, ins.top, ins.bottom, t, fichas, apretada, aire, depende]);
  return {
    reparto: telefono ? reparto : null,
    apretada,
    refInicio,
    refTeclado,
    refRejilla,
    refFin,
    refCuenta,
    refFecha,
    refPie,
  };
}
