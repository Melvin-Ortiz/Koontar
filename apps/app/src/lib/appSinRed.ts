// Web: instala el service worker que deja abrir Koontar sin internet y avisa cuando hay una
// versión nueva lista. En el teléfono la app ya vive en el equipo.
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

const ARCHIVO = '/app-sw.js';
/** Cada cuánto se mira si salió una versión nueva, con la app abierta. */
const REVISAR = 60 * 60_000;

const puede = () =>
  Platform.OS === 'web' &&
  !__DEV__ &&
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator;

/** Devuelve cómo pasar a la versión nueva cuando está lista, o null. */
export function useVersionNueva(): (() => void) | null {
  const [lista, setLista] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    if (!puede()) return;
    let vivo = true;
    let reloj: ReturnType<typeof setInterval> | undefined;
    const mirar = (r: ServiceWorkerRegistration) => {
      // Sin controlador es la primera visita: no hay nada que actualizar.
      if (r.waiting && navigator.serviceWorker.controller) setLista(r.waiting);
      r.addEventListener('updatefound', () => {
        const nueva = r.installing;
        nueva?.addEventListener('statechange', () => {
          if (vivo && nueva.state === 'installed' && navigator.serviceWorker.controller)
            setLista(nueva);
        });
      });
    };
    navigator.serviceWorker
      .register(ARCHIVO, { scope: '/', updateViaCache: 'none' })
      .then((r) => {
        if (!vivo) return;
        mirar(r);
        reloj = setInterval(() => void r.update().catch(() => {}), REVISAR);
      })
      .catch(() => {
        // Un navegador que no lo permite: la app sigue igual, solo que con internet.
      });
    return () => {
      vivo = false;
      clearInterval(reloj);
    };
  }, []);
  if (!lista) return null;
  return () => {
    let recargada = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (recargada) return;
      recargada = true;
      window.location.reload();
    });
    lista.postMessage('actualizar');
  };
}

/** Un trozo de la app que ya no está en el servidor: pasó a otra versión con la página abierta. */
export function esTrozoPerdido(error: unknown): boolean {
  const m = String((error as { message?: unknown } | null)?.message ?? error).toLowerCase();
  return (
    m.includes('loading module') ||
    m.includes('dynamically imported module') ||
    m.includes('requiring unknown module') ||
    m.includes('async require') ||
    m.includes('chunk')
  );
}
