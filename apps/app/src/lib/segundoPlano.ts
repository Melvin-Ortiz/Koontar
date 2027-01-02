// Web: deja preparado lo que falta por enviar para que salga con Koontar cerrada. Los service
// workers no ven el localStorage, así que la cola y la sesión se copian a IndexedDB, y solo
// mientras haya algo pendiente. El envío está en public/cola-sw.js.
import { leerEntorno } from '@/config/entorno';

import type { Almacen } from './almacen';
import { almacen } from './almacen';
import type { Pendiente } from './cola';
import { equipo, estaInstalada } from './equipo';

export type Hecho = { id: string; error?: string };
export type SegundoPlano = {
  /** Copia lo pendiente y pide turno para cuando vuelva la red. */
  preparar: (cola: readonly Pendiente[]) => void;
  /** Al cerrar la sesión no queda copia. */
  olvidar: () => Promise<void>;
  /** Lo que se envió con la app cerrada, una sola vez. */
  recoger: () => Promise<Hecho[]>;
  /** Un solo envío a la vez entre pestañas y service workers. */
  turno: <T>(f: () => Promise<T>) => Promise<T>;
  alEnviar: (avisar: () => void) => () => void;
  /** El almacén de la sesión, que primero mira si el service worker la renovó. */
  envuelve: (a: Almacen) => {
    getItem: (k: string) => string | null | Promise<string | null>;
    setItem: (k: string, v: string) => void;
    removeItem: (k: string) => void;
  };
  /** Si este navegador puede enviar con la app cerrada. */
  enviaCerrada: () => boolean;
};

type Sesion = { refresh_token?: string; expires_at?: number; user?: { id?: string } };

const BASE = 'koontar-cola';
const TABLA = 'datos';
const hay = () => typeof window !== 'undefined' && typeof indexedDB !== 'undefined';

let abierta: Promise<IDBDatabase> | null = null;
function abrir(): Promise<IDBDatabase> {
  abierta ??= new Promise<IDBDatabase>((si, no) => {
    const p = indexedDB.open(BASE, 1);
    p.onupgradeneeded = () => p.result.createObjectStore(TABLA);
    p.onsuccess = () => si(p.result);
    p.onerror = () => no(p.error ?? new Error('IndexedDB'));
  }).catch((e: unknown) => {
    abierta = null;
    throw e;
  });
  return abierta;
}
async function con(f: (t: IDBObjectStore) => void): Promise<void> {
  const base = await abrir();
  await new Promise<void>((si, no) => {
    const t = base.transaction(TABLA, 'readwrite');
    f(t.objectStore(TABLA));
    t.oncomplete = () => si();
    t.onabort = t.onerror = () => no(t.error ?? new Error('IndexedDB'));
  });
}

const claveSesion = (): string | null => {
  const env = leerEntorno();
  return env.ok ? `sb-${new URL(env.entorno.supabaseUrl).hostname.split('.')[0]}-auth-token` : null;
};
const sesionDeAqui = (): Sesion | null => {
  try {
    return JSON.parse(almacen.getItem(claveSesion() ?? '') ?? 'null') as Sesion | null;
  } catch {
    return null;
  }
};

/** Una escritura detrás de otra: la última copia es la que vale. */
let ultima: Promise<unknown> = Promise.resolve();
const enOrden = (f: () => Promise<void>) => {
  ultima = ultima.then(f).catch(() => {
    // Sin IndexedDB (modo privado) la app envía al abrirse, como siempre.
  });
  return ultima as Promise<void>;
};

async function pedirTurno() {
  if (!('serviceWorker' in navigator)) return;
  const r = (await navigator.serviceWorker.getRegistration('/')) as
    (ServiceWorkerRegistration & { sync?: { register: (t: string) => Promise<void> } }) | undefined;
  await r?.sync?.register(BASE);
}

/** Si el service worker renovó la sesión, la de aquí ya no se puede renovar: se cambia por esa. */
async function ponerAlDia(): Promise<void> {
  if (!hay()) return;
  let suya: Sesion | undefined;
  await con((t) => {
    const r = t.get('sesion') as IDBRequest<Sesion | undefined>;
    r.onsuccess = () => {
      suya = r.result;
    };
  });
  const mia = sesionDeAqui();
  const clave = claveSesion();
  if (!suya || !mia || !clave || suya.user?.id !== mia.user?.id) return;
  if ((suya.expires_at ?? 0) > (mia.expires_at ?? 0)) almacen.setItem(clave, JSON.stringify(suya));
}

let alDia: Promise<void> = hay() ? ponerAlDia().catch(() => {}) : Promise.resolve();
if (hay()) {
  // Antes que el oyente de Supabase, que al volver a la app lee la sesión y la renueva.
  const mirar = () => {
    if (!document.hidden) alDia = ponerAlDia().catch(() => {});
  };
  window.addEventListener('visibilitychange', mirar, true);
}
const canal = hay() && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(BASE) : null;
canal?.addEventListener('message', (e: MessageEvent<unknown>) => {
  if (e.data === 'sesion') alDia = ponerAlDia().catch(() => {});
});

export const segundoPlano: SegundoPlano = {
  preparar: (cola) => {
    if (!hay()) return;
    const env = leerEntorno();
    const pendientes = cola.filter((p) => !p.error);
    void enOrden(async () => {
      if (!env.ok || pendientes.length === 0) return con((t) => void t.clear());
      await con((t) => {
        t.put(pendientes, 'cola');
        t.put({ url: env.entorno.supabaseUrl, llave: env.entorno.supabaseKey }, 'config');
        const s = sesionDeAqui();
        if (s) t.put(s, 'sesion');
      });
      await pedirTurno();
      // Que el equipo no borre lo pendiente si le falta espacio. Firefox lo pregunta: ahí no.
      if (estaInstalada() && equipo()?.navegador !== 'firefox')
        await navigator.storage?.persist?.().catch(() => false);
    });
  },
  olvidar: () => (hay() ? enOrden(() => con((t) => void t.clear())) : Promise.resolve()),
  recoger: async () => {
    if (!hay()) return [];
    let hechos: Hecho[] = [];
    await con((t) => {
      const r = t.get('hechos') as IDBRequest<Hecho[] | undefined>;
      r.onsuccess = () => {
        hechos = r.result ?? [];
        if (r.result) t.delete('hechos');
      };
    }).catch(() => {});
    return hechos;
  },
  turno: (f) =>
    hay() && navigator.locks ? (navigator.locks.request(BASE, f) as ReturnType<typeof f>) : f(),
  alEnviar: (avisar) => {
    const oir = (e: MessageEvent<unknown>) => e.data === 'enviado' && avisar();
    canal?.addEventListener('message', oir);
    return () => canal?.removeEventListener('message', oir);
  },
  envuelve: (a) => ({
    getItem: async (k) => {
      await alDia;
      return a.getItem(k);
    },
    setItem: (k, v) => a.setItem(k, v),
    removeItem: (k) => a.removeItem(k),
  }),
  enviaCerrada: () => hay() && 'serviceWorker' in navigator && 'SyncManager' in window,
};
