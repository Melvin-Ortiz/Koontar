// Muestra los avisos de Koontar aunque la app esté cerrada, y al tocarlos la abre donde toca.
// No guarda la app ni toca ninguna dirección.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const rutaSegura = (r) =>
  typeof r === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(r) ? r : '/avisos';

self.addEventListener('push', (e) => {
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

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const ruta = rutaSegura(e.notification.data && e.notification.data.ruta);
  e.waitUntil(
    (async () => {
      const abiertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const ventana = abiertas.find((v) => v.focused) || abiertas[0];
      if (ventana) {
        try {
          await ventana.focus();
          ventana.postMessage({ koontar: 'abrir', ruta });
          return;
        } catch {
          // El navegador no dejó enfocarla: se abre otra.
        }
      }
      await self.clients.openWindow(ruta);
    })(),
  );
});
