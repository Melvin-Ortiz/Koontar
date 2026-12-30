// Muestra los avisos de Koontar aunque la app esté cerrada, y al tocarlos la abre donde toca.
// No guarda la app ni toca ninguna dirección.
importScripts('/cola-sw.js');

const CAJA = 'koontar-avisos';
const PENDIENTE = '/avisos-sw/pendiente';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const rutaSegura = (r) =>
  typeof r === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(r) ? r : '/avisos';

self.addEventListener('push', (e) => {
  // El equipo está despierto y con red: se aprovecha para enviar lo que se anotó sin internet.
  e.waitUntil(self.enviarCola().catch(() => {}));
  // iPhone con iOS 18.4 o más ya trae el aviso armado y lo muestra él, que es donde el toque
  // menos se pierde. Mostrar otro encima lo cambiaría por uno que falla más.
  if (e.notification) return;
  let m = {};
  try {
    m = e.data.json();
  } catch {
    // Sin contenido legible igual se avisa: el navegador exige mostrar algo.
  }
  const ruta = rutaSegura(m.ruta);
  e.waitUntil(
    self.registration.showNotification(m.titulo || 'Koontar', {
      body: m.cuerpo || 'Tienes un aviso nuevo.',
      icon: '/iconos/koontar-192.png',
      badge: '/iconos/aviso-96.png',
      lang: 'es',
      tag: `${ruta}|${m.titulo || ''}`,
      data: { ruta },
    }),
  );
});

/** En iPhone el mensaje a la app se pierde si estaba dormida: la ruta queda aquí y ella la lee. */
async function dejarPendiente(ruta) {
  try {
    const caja = await caches.open(CAJA);
    await caja.put(PENDIENTE, new Response(JSON.stringify({ ruta, cuando: Date.now() })));
  } catch {
    // Sin dónde guardar, queda el mensaje.
  }
}

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const ruta = rutaSegura(e.notification.data && e.notification.data.ruta);
  e.waitUntil(
    (async () => {
      const guardando = dejarPendiente(ruta);
      const abiertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const ventana = abiertas.find((v) => v.focused) || abiertas[0];
      const decirle = () => ventana.postMessage({ koontar: 'abrir', ruta });
      if (ventana) {
        try {
          await ventana.focus();
          await guardando;
          return decirle();
        } catch {
          // El navegador no dejó enfocarla: se abre otra.
        }
      }
      try {
        await self.clients.openWindow(ruta);
      } catch {
        if (ventana) decirle();
      }
      await guardando;
    })(),
  );
});

// El navegador cambió la dirección de este equipo. Aquí no hay sesión para decírselo al
// servidor: se deja lista la nueva y la app la registra la próxima vez que abre.
self.addEventListener('pushsubscriptionchange', (e) => {
  const llave = e.oldSubscription && e.oldSubscription.options.applicationServerKey;
  if (e.newSubscription || !llave) return;
  e.waitUntil(
    self.registration.pushManager
      .subscribe({ userVisibleOnly: true, applicationServerKey: llave })
      .catch(() => {}),
  );
});
