// Web: instala el service worker que deja abrir Koontar sin internet y la mantiene al día. Una
// versión nueva entra sola al abrir la app; si ya está abierta se avisa, y si la persona lo deja
// para luego entra la próxima vez. En el teléfono la app ya vive en el equipo.
import { usePathname } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { clienteConsultas } from './consultas';
import { estaInstalada } from './equipo';
import { DORMIDA, esDeTrabajo, pasaSola } from './version.logica';

const ARCHIVO = '/app-sw.js';
/** Cada cuánto se mira si salió una versión nueva con la app a la vista: pesa casi nada. */
const REVISAR = 2 * 60_000;
/** Al volver a la app, si no se miró hace nada. */
const AL_VOLVER = 15_000;
const RECARGA = 'koontar.version.recarga';

const puede = () =>
  Platform.OS === 'web' &&
  !__DEV__ &&
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator;

const ultimaRecarga = () => {
  try {
    return Number(sessionStorage.getItem(RECARGA) ?? 0);
  } catch {
    // Sin cómo recordarlo, mejor preguntar que dar vueltas.
    return Date.now();
  }
};

/** Algo que una recarga borraría. */
const ocupada = () =>
  esDeTrabajo(location.pathname) ||
  clienteConsultas.isMutating() > 0 ||
  document.querySelector('[aria-modal="true"]') !== null ||
  [
    ...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      'textarea, input:not([type=checkbox]):not([type=radio]):not([type=file])',
    ),
  ].some((x) => x.value.trim() !== '');

/** Si la app que está a la vista es la misma que trae ese service worker. */
function esLaMisma(sw: ServiceWorker): Promise<boolean> {
  const guion = document.querySelector<HTMLScriptElement>('script[src*="/js/web/entry"]');
  if (!guion) return Promise.resolve(false);
  return new Promise((listo) => {
    const canal = new MessageChannel();
    const reloj = setTimeout(() => listo(false), 1500);
    canal.port1.onmessage = (e) => {
      clearTimeout(reloj);
      listo(e.data === true);
    };
    sw.postMessage({ tienes: new URL(guion.src).pathname }, [canal.port2]);
  });
}

type Actualizacion = { actualizar: () => void; luego: () => void };

/** Null mientras no haya nada que preguntarle a la persona. */
export function useVersionNueva(): Actualizacion | null {
  const [preguntar, setPreguntar] = useState(false);
  // `true`: otra pestaña ya pasó a la nueva y a esta solo le falta recargar.
  const nueva = useRef<ServiceWorker | true | null>(null);
  const momento = useRef({ abierta: 0, toco: false });
  const pasando = useRef(false);

  const pasar = useCallback(() => {
    if (pasando.current || !nueva.current) return;
    pasando.current = true;
    try {
      sessionStorage.setItem(RECARGA, String(Date.now()));
    } catch {
      // Sin almacenamiento solo pasa cuando la persona lo pide.
    }
    let recargada = false;
    const recargar = () => {
      if (recargada) return;
      recargada = true;
      window.location.reload();
    };
    if (nueva.current === true) return recargar();
    navigator.serviceWorker.addEventListener('controllerchange', recargar);
    nueva.current.postMessage('actualizar');
    setTimeout(recargar, 4000);
  }, []);

  const intentar = useCallback(() => {
    if (!nueva.current || pasando.current) return;
    const m = { ahora: Date.now(), ...momento.current, ultimaRecarga: ultimaRecarga() };
    if (document.visibilityState === 'visible' && pasaSola({ ...m, ocupada: ocupada() })) pasar();
    else setPreguntar(true);
  }, [pasar]);

  useEffect(() => {
    if (!puede()) return;
    const { serviceWorker } = navigator;
    let vivo = true;
    let registro: ServiceWorkerRegistration | null = null;
    let ultima = Date.now();
    let oculta: number | null = null;
    // Sin controlador es la primera visita: no hay nada que actualizar.
    let habia = serviceWorker.controller !== null;
    momento.current = { abierta: Date.now(), toco: false };

    const lista = async (sw: ServiceWorker) => {
      if (!serviceWorker.controller) return;
      // Al abrir con internet, la página ya llega nueva: solo falta que tome el relevo, sin
      // que se note.
      if (await esLaMisma(sw)) return sw.postMessage('actualizar');
      if (!vivo) return;
      nueva.current = sw;
      intentar();
    };
    const seguir = (sw: ServiceWorker | null) => {
      if (!sw) return;
      if (sw.state === 'installed') void lista(sw);
      else
        sw.addEventListener('statechange', () => {
          if (sw.state === 'installed') void lista(sw);
        });
    };
    const revisar = () => {
      if (!registro || document.visibilityState !== 'visible' || navigator.onLine === false) return;
      ultima = Date.now();
      void registro.update().catch(() => {});
    };
    const cambio = async () => {
      if (pasando.current) return;
      if (!habia) {
        habia = true;
        return;
      }
      const sw = serviceWorker.controller;
      if (!sw || (await esLaMisma(sw)) || !vivo) return;
      nueva.current = true;
      intentar();
    };
    // Instalada no se recarga nunca: el teléfono la duerme y la despierta donde estaba, con el
    // reloj parado. Volver después de un rato cuenta como abrirla.
    const visible = () => {
      if (document.visibilityState !== 'visible') {
        oculta = Date.now();
        return;
      }
      if (oculta && Date.now() - oculta >= DORMIDA) {
        momento.current = { abierta: Date.now(), toco: false };
        intentar();
      }
      oculta = null;
      if (Date.now() - ultima > AL_VOLVER) revisar();
    };
    const toque = () => {
      momento.current.toco = true;
    };

    serviceWorker
      .register(ARCHIVO, { scope: '/', updateViaCache: 'none' })
      .then((r) => {
        if (!vivo) return;
        registro = r;
        seguir(r.waiting);
        seguir(r.installing);
        r.addEventListener('updatefound', () => seguir(r.installing));
        // Lo que se anotó sin internet espera aquí: que el equipo no lo borre si le falta sitio.
        if (estaInstalada()) void navigator.storage?.persist?.().catch(() => false);
      })
      .catch(() => {
        // Un navegador que no lo permite: la app sigue igual, solo que con internet.
      });
    const reloj = setInterval(revisar, REVISAR);
    serviceWorker.addEventListener('controllerchange', cambio);
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('online', revisar);
    window.addEventListener('pointerdown', toque, true);
    window.addEventListener('keydown', toque, true);
    return () => {
      vivo = false;
      clearInterval(reloj);
      serviceWorker.removeEventListener('controllerchange', cambio);
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('online', revisar);
      window.removeEventListener('pointerdown', toque, true);
      window.removeEventListener('keydown', toque, true);
    };
  }, [intentar]);

  // Iniciar sesión también es abrirla.
  const ruta = usePathname();
  const anterior = useRef(ruta);
  useEffect(() => {
    const entro = anterior.current === '/entrar' && ruta !== '/entrar';
    anterior.current = ruta;
    if (!entro) return;
    momento.current = { abierta: Date.now(), toco: false };
    if (puede()) intentar();
  }, [ruta, intentar]);

  if (!preguntar) return null;
  return { actualizar: pasar, luego: () => setPreguntar(false) };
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
