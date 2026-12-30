// Guardar un archivo desde la web. En la app instalada en iPhone una descarga no se ve en
// ninguna parte: se ofrece Compartir, que deja guardarlo en Archivos o mandarlo.
import { ErrorParaPersona } from '@koontar/core';

import { equipo } from './equipo';

/** Devuelve si quedó guardado o compartido; false si la persona lo canceló. */
export async function guardarEnWeb(archivo: File): Promise<boolean> {
  if (equipo()?.sistema === 'ios' && navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo] });
      return true;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false;
      // Sin permiso para abrir el menú: queda la descarga de siempre.
    }
  }
  // La ventana de Instagram, Facebook y otras apps descarta las descargas sin decir nada.
  if (equipo()?.navegador === 'dentro')
    throw new ErrorParaPersona('Aquí no se puede guardar. Abre Koontar en Chrome o Safari.');
  const url = URL.createObjectURL(archivo);
  const a = document.createElement('a');
  a.href = url;
  a.download = archivo.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Safari tarda en empezar: si se borra antes, el archivo llega vacío.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}
