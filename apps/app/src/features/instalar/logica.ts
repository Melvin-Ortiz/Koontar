// Cómo se instala Koontar en cada equipo. Los nombres de los botones son los que muestran el
// iPhone, Chrome y los demás en español de Latinoamérica.
import type { Equipo } from '@/lib/equipo';
import type { NombreIcono } from '@/ui/iconos';

export type Paso = { icono: NombreIcono; texto: string };
export type Instalacion =
  | { modo: 'instalada' | 'boton' }
  /** `otro`: aquí no se puede; los pasos dicen dónde sí. */
  | { modo: 'pasos' | 'otro'; pasos: Paso[]; nota?: string };

const COMPARTIR: Paso = { icono: 'export', texto: 'Toca Compartir.' };

function enIphone(e: Equipo): Instalacion {
  const nombre = e.tableta ? 'iPad' : 'iPhone';
  if (e.navegador === 'dentro')
    return {
      modo: 'otro',
      pasos: [
        { icono: 'dots-three', texto: 'Toca los tres puntos o el botón Compartir.' },
        { icono: 'globe-hemisphere-west', texto: 'Elige Abrir en Safari.' },
      ],
      nota: 'Desde esta ventana no se puede instalar.',
    };
  const nueva = (e.version ?? 0) >= 26;
  const deSafari = e.navegador === 'safari';
  return {
    modo: 'pasos',
    pasos: [
      // En el iPhone con iOS 26, Safari guarda Compartir dentro de los tres puntos.
      nueva && deSafari && !e.tableta
        ? { icono: 'dots-three', texto: 'Toca los tres puntos y luego Compartir.' }
        : COMPARTIR,
      { icono: 'plus', texto: 'Baja en la lista, o toca Más, y elige «Agregar a Inicio».' },
      nueva
        ? { icono: 'check', texto: 'Deja encendido «Abrir como app web» y toca Agregar.' }
        : { icono: 'check', texto: 'Toca Agregar.' },
      { icono: 'device-mobile', texto: 'Abre Koontar desde su icono y entra con tu correo.' },
    ],
    nota:
      e.version !== null && e.version < 16.4
        ? `Para recibir notificaciones, actualiza tu ${nombre} a iOS 16.4 o más.`
        : undefined,
  };
}

function enAndroid(e: Equipo): Instalacion {
  if (e.navegador === 'dentro')
    return {
      modo: 'otro',
      pasos: [
        { icono: 'dots-three', texto: 'Toca los tres puntos.' },
        { icono: 'globe-hemisphere-west', texto: 'Elige Abrir en Chrome.' },
      ],
      nota: 'Desde esta ventana no se puede instalar.',
    };
  if (e.navegador === 'samsung')
    return {
      modo: 'pasos',
      pasos: [
        { icono: 'sliders', texto: 'Toca el menú de las tres líneas.' },
        { icono: 'plus', texto: 'Elige «Agregar página a» y luego «Pantalla de inicio».' },
        { icono: 'check', texto: 'Toca Agregar.' },
      ],
    };
  return {
    modo: 'pasos',
    pasos: [
      { icono: 'dots-three', texto: 'Toca los tres puntos del navegador.' },
      { icono: 'download', texto: 'Elige «Instalar» o «Agregar a la pantalla principal».' },
      { icono: 'check', texto: 'Confirma en Instalar.' },
    ],
  };
}

export function comoInstalar(
  e: Equipo,
  { instalada, directo }: { instalada: boolean; directo: boolean },
): Instalacion {
  if (instalada) return { modo: 'instalada' };
  if (directo) return { modo: 'boton' };
  if (e.sistema === 'ios') return enIphone(e);
  if (e.sistema === 'android') return enAndroid(e);
  if (e.sistema === 'mac' && e.navegador === 'safari' && (e.version ?? 0) >= 17)
    return {
      modo: 'pasos',
      pasos: [
        { icono: 'squares', texto: 'Arriba, abre el menú Archivo.' },
        { icono: 'plus', texto: 'Elige «Agregar al Dock».' },
        { icono: 'check', texto: 'Toca Agregar.' },
      ],
    };
  if (e.navegador === 'chrome' || e.navegador === 'edge')
    return {
      modo: 'pasos',
      pasos: [
        {
          icono: 'download',
          texto: 'Toca el icono de instalar, al final de la barra de direcciones.',
        },
        { icono: 'check', texto: 'Confirma en Instalar.' },
      ],
      nota: 'Si no ves ese icono, ya la tienes instalada.',
    };
  return {
    modo: 'otro',
    pasos: [
      { icono: 'globe-hemisphere-west', texto: 'Abre Koontar en Chrome o en Edge.' },
      { icono: 'download', texto: 'Vuelve aquí y toca Instalar.' },
    ],
    nota: 'Este navegador no instala páginas.',
  };
}

/** Si vale la pena ofrecerla sin que la pidan: en un teléfono, o donde basta un botón. */
export const seOfrece = (e: Equipo, i: Instalacion): boolean =>
  i.modo === 'boton' || (i.modo === 'pasos' && (e.sistema === 'ios' || e.sistema === 'android'));
