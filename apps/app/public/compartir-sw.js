// Recibe lo que se comparte desde otra app del teléfono ("Compartir" → Koontar): un aviso del
// banco, la foto de una factura o un estado de cuenta. Lo deja en este equipo y abre
// "Anótalo por mí", que lo recoge y lo borra. Solo atiende /compartir: no guarda la app ni
// toca ninguna otra dirección.
const CAJA = 'koontar-compartido';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function recibir(pedido) {
  try {
    const f = await pedido.formData();
    const texto = [f.get('titulo'), f.get('texto'), f.get('enlace')]
      .filter((x) => typeof x === 'string' && x.trim())
      .join('\n');
    const archivos = f.getAll('archivos').filter((x) => typeof x !== 'string');
    await caches.delete(CAJA);
    const caja = await caches.open(CAJA);
    await Promise.all(
      archivos.map((a, i) =>
        caja.put(`/compartido/${i}`, new Response(a, { headers: { 'x-tipo': a.type } })),
      ),
    );
    await caja.put(
      '/compartido/datos',
      new Response(JSON.stringify({ texto, nombres: archivos.map((a) => a.name) })),
    );
  } catch {
    // Se abre la pantalla vacía: mejor que un error.
  }
  return Response.redirect('/anotar?de=compartido', 303);
}

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== self.location.origin || u.pathname !== '/compartir') return;
  e.respondWith(
    e.request.method === 'POST' ? recibir(e.request) : Response.redirect('/anotar', 303),
  );
});
