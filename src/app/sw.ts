/// <reference lib="webworker" />
// El `lib` de webworker se referencia aquí y no en `tsconfig.json` a propósito:
// `ServiceWorkerGlobalScope` solo existe en este archivo, y añadir "webworker"
// a los `lib` globales lo pondría en conflicto con "dom" en todo el resto de la
// app (ambos declaran `self`, `location`, `fetch`… con firmas distintas).

import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { CacheFirst, NetworkOnly, Serwist, StaleWhileRevalidate } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

/**
 * Service worker de Koontar.
 *
 * REGLA INVIOLABLE: este archivo no cachea NADA autenticado.
 *
 * Koontar muestra saldos, deudas y patrimonio. Una respuesta cacheada es un
 * archivo en disco que sobrevive al logout y que, en un teléfono compartido,
 * puede acabar frente a otra persona. Peor aún: el Cache Storage se indexa por
 * URL, no por usuario, así que si dos cuentas usan el mismo dispositivo la
 * segunda podría leer la respuesta de la primera.
 *
 * Por eso NO se usa `defaultCache` de `@serwist/next/worker`: su preset cachea
 * páginas, datos de RSC y respuestas de API, que es exactamente lo que aquí
 * está prohibido. Las reglas de abajo son explícitas y la última es un
 * `NetworkOnly` que atrapa todo lo no declarado — la omisión falla hacia la
 * red, nunca hacia el caché.
 */

/** Assets inmutables de Next: llevan hash en el nombre, así que nunca rancian. */
const ESTATICOS_INMUTABLES = /^\/_next\/static\/.*/i;

/** Iconos, logos y demás binarios de `public/`. Cambian poco y no son sensibles. */
const IMAGENES_PUBLICAS = /^\/(icons|.*\.(?:png|jpg|jpeg|svg|webp|avif|ico))/i;

const serwist = new Serwist({
  // Solo entra al precache lo que `@serwist/next` considera estático.
  precacheEntries: self.__SW_MANIFEST,

  // Deliberadamente FALSE. Con `skipWaiting: true` el SW nuevo se activa solo y
  // `controllerchange` recarga la página sin avisar — capaz de borrar un
  // formulario de movimiento a medio llenar. En su lugar, el SW nuevo espera y
  // <RegistroServiceWorker/> ofrece un botón "Actualizar"; solo entonces se
  // envía SKIP_WAITING (ver el listener al final de este archivo).
  skipWaiting: false,
  clientsClaim: true,

  // Arranca la petición de red en paralelo al boot del SW: evita el retraso
  // que de otro modo el SW añade a cada navegación.
  navigationPreload: true,

  runtimeCaching: [
    {
      matcher: ({ url, sameOrigin }) =>
        sameOrigin && ESTATICOS_INMUTABLES.test(url.pathname),
      handler: new CacheFirst({
        cacheName: "koontar-estaticos",
      }),
    },
    {
      matcher: ({ url, sameOrigin, request }) =>
        sameOrigin &&
        request.destination === "image" &&
        IMAGENES_PUBLICAS.test(url.pathname),
      handler: new StaleWhileRevalidate({
        cacheName: "koontar-imagenes",
      }),
    },
    {
      // Las fuentes de Google las auto-hospeda `next/font`, así que ya caen en
      // `/_next/static`. Esta regla cubre el caso de que alguna quede externa.
      matcher: ({ url }) =>
        url.origin === "https://fonts.gstatic.com" ||
        url.origin === "https://fonts.googleapis.com",
      handler: new CacheFirst({ cacheName: "koontar-fuentes" }),
    },
    {
      // TODO LO DEMÁS va a la red y no deja rastro: navegaciones, Server
      // Actions, RSC payloads, y cualquier llamada a Supabase.
      matcher: () => true,
      handler: new NetworkOnly(),
    },
  ],

  fallbacks: {
    entries: [
      {
        url: "/sin-conexion",
        matcher: ({ request }) => request.destination === "document",
      },
    ],
  },
});

serwist.addEventListeners();

/**
 * Al cerrar sesión, la app envía este mensaje. Borra todo el Cache Storage:
 * hoy no debería haber nada sensible dentro (ver regla de arriba), pero es la
 * red de seguridad para que un fallo futuro en una regla de caché no se
 * convierta en una fuga entre cuentas.
 */
self.addEventListener("message", (event) => {
  // Lo envía el botón "Actualizar" del aviso de versión nueva. Es el único
  // camino por el que un SW nuevo toma el control, siempre a petición explícita
  // del usuario.
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }

  if (event.data?.type === "KOONTAR_LIMPIAR_CACHE") {
    event.waitUntil(
      caches.keys().then((claves) => Promise.all(claves.map((c) => caches.delete(c)))),
    );
  }
});
