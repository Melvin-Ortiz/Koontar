// Web: instala el service worker que deja abrir Koontar sin internet y avisa cuando hay una
// versión nueva lista. En el teléfono la app ya vive en el equipo.
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { estaInstalada } from './equipo';

const ARCHIVO = '/app-sw.js';
/** Cada cuánto se mira si salió una versión nueva, con la app abierta. */
const REVISAR = 60 * 60_000;
/** Al volver a la app, si no se miró hace poco. */
const AL_VOLVER = 5 * 60_000;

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
    let alVolver: (() => void) | undefined;
    let ultima = Date.now();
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
        // Lo que se anotó sin internet espera aquí: que el equipo no lo borre si le falta sitio.
        if (estaInstalada()) void navigator.storage?.persist?.().catch(() => false);
        const revisar = () => {
          ultima = Date.now();
          void r.update().catch(() => {});
        };
        reloj = setInterval(revisar, REVISAR);
        // Instalada no se recarga nunca: el teléfono la duerme y la despierta con el reloj
        // parado. Se mira al volver a ella.
        alVolver = () => {
          if (document.visibilityState === 'visible' && Date.now() - ultima > AL_VOLVER) revisar();
        };
        document.addEventListener('visibilitychange', alVolver);
      })
      .catch(() => {
        // Un navegador que no lo permite: la app sigue igual, solo que con internet.
      });
    return () => {
      vivo = false;
      clearInterval(reloj);
      if (alVolver) document.removeEventListener('visibilitychange', alVolver);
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
