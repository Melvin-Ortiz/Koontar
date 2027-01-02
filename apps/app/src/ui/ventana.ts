import { claseVentana, type ClaseVentana } from '@koontar/tokens';
import { useEffect, useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

/** Clase de ventana actual: teléfono, tablet, escritorio o ancho. */
export function useVentana(): {
  clase: ClaseVentana;
  ancho: number;
  alto: number;
  amplia: boolean;
  /** Caben dos tarjetas lado a lado sin apretar sus textos (tableta de pie en adelante). */
  doble: boolean;
  grande: boolean;
} {
  const { width, height } = useWindowDimensions();
  const clase = claseVentana(width);
  return {
    clase,
    ancho: width,
    alto: height,
    amplia: clase !== 'telefono',
    doble: width >= 800,
    grande: clase === 'escritorio' || clase === 'ancho',
  };
}

const seEscribe = () =>
  /^(?:INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '') &&
  !/^(?:checkbox|radio|file|button)$/.test((document.activeElement as HTMLInputElement).type);

/**
 * Web en un teléfono: el teclado está abierto. Ningún navegador lo dice; se sabe porque hay un
 * campo en uso y la ventana quedó mucho más baja que la pantalla.
 */
export function useTeclado(): boolean {
  const { height } = useWindowDimensions();
  const [escribe, setEscribe] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const ver = () => setEscribe(seEscribe());
    const alSalir = () => setTimeout(ver, 0);
    document.addEventListener('focusin', ver);
    document.addEventListener('focusout', alSalir);
    return () => {
      document.removeEventListener('focusin', ver);
      document.removeEventListener('focusout', alSalir);
    };
  }, []);
  return Platform.OS === 'web' && escribe && height < window.screen.height * 0.75;
}

/**
 * Columnas de una rejilla que llenan todo el ancho, sin franja vacía: cuántas caben con
 * un mínimo por celda, y el ancho exacto de cada una.
 */
export function rejilla(
  anchoDisponible: number,
  minimo: number,
  separacion: number,
  maximoColumnas = 6,
) {
  const columnas = Math.max(
    1,
    Math.min(maximoColumnas, Math.floor((anchoDisponible + separacion) / (minimo + separacion))),
  );
  const celda = (anchoDisponible - separacion * (columnas - 1)) / columnas;
  return { columnas, celda };
}
