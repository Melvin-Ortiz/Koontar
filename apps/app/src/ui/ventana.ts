import { claseVentana, type ClaseVentana } from '@koontar/tokens';
import { useWindowDimensions } from 'react-native';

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
