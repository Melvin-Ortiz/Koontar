// La versión anterior de Koontar instalaba un service worker en /sw.js. La app nueva no usa
// ninguno: este archivo lo reemplaza para que se desinstale solo, borre sus cachés y
// recargue las pestañas abiertas con la versión nueva.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      const claves = await caches.keys();
      await Promise.all(claves.map((clave) => caches.delete(clave)));
      await self.registration.unregister();
      const ventanas = await self.clients.matchAll({ type: 'window' });
      ventanas.forEach((ventana) => ventana.navigate(ventana.url));
    })(),
  );
});
