// En la app de tiendas todavía no se recorta una foto: ahí se elige un avatar o las iniciales.
// La foto que se puso desde la web sí se ve.
import type { FotoElegida } from './foto';

export const PUEDE_SUBIR = false;

export async function elegirFoto(): Promise<FotoElegida | null> {
  return null;
}
export async function recortar(): Promise<string> {
  throw new Error('Por ahora la foto se pone desde koontar en el navegador.');
}
