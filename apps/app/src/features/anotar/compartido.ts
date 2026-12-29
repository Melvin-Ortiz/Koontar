// Lo que pasa de una pantalla a otra o llega desde otra app del teléfono: un texto o archivos.
// Vive en memoria: se entrega una sola vez.
import { Platform } from 'react-native';

import type { ArchivoElegido } from '../importar/archivos';

type Entrega = { texto: string; archivos: ArchivoElegido[] };
const pendientes: Partial<Record<'anotar' | 'importar', Entrega>> = {};

export function entregar(a: 'anotar' | 'importar', e: Partial<Entrega>) {
  pendientes[a] = { texto: e.texto ?? '', archivos: e.archivos ?? [] };
}

export function recoger(quien: 'anotar' | 'importar'): Entrega | null {
  const e = pendientes[quien] ?? null;
  delete pendientes[quien];
  return e;
}

// ------------------------------------------------------------------ desde otra app

const CAJA = 'koontar-compartido';

/** Lo que dejó public/compartir-sw.js. Se borra al recogerlo. */
export async function recogerCompartido(): Promise<Entrega | null> {
  if (Platform.OS !== 'web' || typeof caches === 'undefined') return null;
  try {
    const caja = await caches.open(CAJA);
    const r = await caja.match('/compartido/datos');
    if (!r) return null;
    const { texto, nombres } = (await r.json()) as { texto: string; nombres: string[] };
    const archivos: ArchivoElegido[] = [];
    for (const [i, nombre] of nombres.entries()) {
      const a = await caja.match(`/compartido/${i}`);
      if (a) archivos.push({ nombre, bytes: new Uint8Array(await a.arrayBuffer()) });
    }
    await caches.delete(CAJA);
    return { texto, archivos };
  } catch {
    return null;
  }
}

/** Deja listo "Compartir" → Koontar en los teléfonos donde la app está instalada. */
export function prepararCompartir() {
  if (Platform.OS !== 'web' || __DEV__ || !('serviceWorker' in navigator)) return;
  void navigator.serviceWorker
    .register('/compartir-sw.js', { scope: '/compartir' })
    .catch(() => undefined);
}
