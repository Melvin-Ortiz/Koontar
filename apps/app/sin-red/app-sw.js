// Koontar sin internet: guarda la app (no los datos) en el equipo.
//
//  - Una página se pide a la red y, si no responde pronto, se abre la guardada.
//  - Los archivos con huella en el nombre no cambian nunca: primero los guardados.
//  - Lo de Supabase y cualquier otro sitio no pasa por aquí.
//  - Una versión nueva espera a que la app diga cuándo (src/lib/appSinRed.ts): mezclar dos
//    versiones rompería las pantallas a medio cargar.
importScripts('/cola-sw.js');

const VERSION = '__VERSION__';
const ARCHIVOS = /* __ARCHIVOS__ */ [];
const CAJA = `koontar-app-${VERSION}`;
const CAJA_LECTOR = 'koontar-lector-1';
const ESPERA_RED = 3500;
/** El nombre cambia con el contenido. */
const CON_HUELLA = /^\/(_expo\/static|assets)\//;

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const caja = await caches.open(CAJA);
      const traer = async (ruta) => {
        // Lo que no cambió desde la versión anterior no se vuelve a bajar: son varios MB.
        const hay = CON_HUELLA.test(ruta) && (await caches.match(ruta));
        if (hay) return caja.put(ruta, hay);
        // De la red y no del caché del navegador: index.html podría ser el de la anterior.
        return caja.add(new Request(ruta, { cache: 'reload' }));
      };
      for (let i = 0; i < ARCHIVOS.length; i += 8)
        await Promise.all(ARCHIVOS.slice(i, i + 8).map(traer));
    })(),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      const viejas = (await caches.keys()).filter(
        (k) => k.startsWith('koontar-app-') && k !== CAJA,
      );
      await Promise.all(viejas.map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'actualizar') void self.skipWaiting();
  // La app pregunta si ya es de esta versión.
  if (e.data?.tienes) e.ports[0]?.postMessage(ARCHIVOS.includes(e.data.tienes));
});

const guardada = (ruta) => caches.open(CAJA).then((c) => c.match(ruta));

/** La página de la red si llega a tiempo; si no, la guardada. */
async function pagina(pedido) {
  const deLaRed = fetch(pedido);
  const aTiempo = await Promise.race([
    deLaRed.catch(() => null),
    new Promise((si) => setTimeout(() => si(null), ESPERA_RED)),
  ]);
  if (aTiempo?.ok) return aTiempo;
  return (await guardada('/index.html')) ?? aTiempo ?? deLaRed;
}

async function primeroGuardado(pedido, nombre) {
  const caja = await caches.open(nombre);
  const hay = await caja.match(pedido);
  if (hay) return hay;
  const r = await fetch(pedido);
  // Un archivo que ya no existe llega como página (200, text/html): eso no se guarda.
  if (r.ok && !(r.headers.get('content-type') ?? '').includes('text/html'))
    await caja.put(pedido, r.clone()).catch(() => {});
  return r;
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const u = new URL(request.url);
  if (request.method !== 'GET' || u.origin !== self.location.origin) return;
  if (u.pathname.startsWith('/correo/') || u.pathname.startsWith('/vitrina/')) return;
  if (request.mode === 'navigate') return e.respondWith(pagina(request));
  if (CON_HUELLA.test(u.pathname)) return e.respondWith(primeroGuardado(request, CAJA));
  if (u.pathname.startsWith('/lector/'))
    return e.respondWith(primeroGuardado(request, CAJA_LECTOR));
  if (ARCHIVOS.includes(u.pathname))
    e.respondWith(
      fetch(request).catch(async () => (await guardada(u.pathname)) ?? Response.error()),
    );
});
