// Envía lo que se anotó sin internet, aunque Koontar esté cerrada. Lo cargan los dos service
// workers: el de la app, cuando el navegador avisa que volvió la red (Android, Chrome y Edge), y el
// de los avisos, cuando llega uno (es lo único que despierta a una app web en el iPhone).
//
// La app deja aquí, en IndexedDB, lo que falta por enviar y la sesión (src/lib/segundoPlano.ts).
// Mandar dos veces lo mismo no lo duplica: cada envío lleva su número de solicitud.
(() => {
  const BASE = 'koontar-cola';
  const TABLA = 'datos';
  const ETIQUETA = 'koontar-cola';

  const abrir = () =>
    new Promise((si, no) => {
      const p = indexedDB.open(BASE, 1);
      p.onupgradeneeded = () => p.result.createObjectStore(TABLA);
      p.onsuccess = () => si(p.result);
      p.onerror = () => no(p.error);
    });

  /** Lee y cambia en una sola transacción: la app puede estar escribiendo a la vez. */
  async function cambiar(clave, f) {
    const base = await abrir();
    try {
      return await new Promise((si, no) => {
        const t = base.transaction(TABLA, 'readwrite');
        const tabla = t.objectStore(TABLA);
        let nuevo;
        const r = tabla.get(clave);
        r.onsuccess = () => {
          nuevo = f(r.result);
          if (nuevo !== undefined) tabla.put(nuevo, clave);
        };
        t.oncomplete = () => si(nuevo);
        t.onabort = t.onerror = () => no(t.error);
      });
    } finally {
      base.close();
    }
  }
  const leer = async (clave) => {
    let valor;
    await cambiar(clave, (x) => {
      valor = x;
      return undefined;
    });
    return valor;
  };

  /** Un permiso que sirva: el guardado o, si venció, uno nuevo. Null si la sesión ya no vale. */
  async function permiso(config) {
    const sesion = await leer('sesion');
    if (!sesion?.refresh_token) return null;
    if (sesion.expires_at * 1000 > Date.now() + 60_000) return sesion;
    const r = await fetch(`${config.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { apikey: config.llave, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: sesion.refresh_token }),
    });
    if (r.status === 429 || r.status >= 500) throw new Error('servidor');
    if (!r.ok) return null;
    const nueva = await r.json();
    const lista = {
      ...sesion,
      ...nueva,
      expires_at: nueva.expires_at ?? Math.floor(Date.now() / 1000) + nueva.expires_in,
    };
    await cambiar('sesion', (x) => (x ? lista : undefined));
    // La app tiene que seguir con esta: la anterior ya no se puede renovar.
    canal()?.postMessage('sesion');
    return lista;
  }

  let altavoz;
  const canal = () =>
    (altavoz ??= typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(BASE));

  const anotar = (hecho) => cambiar('hechos', (x) => [...(x ?? []), hecho]);
  const quitar = (id) => cambiar('cola', (x) => (x ?? []).filter((p) => p.solicitud_id !== id));

  /** Lanza si quedó algo por la red o por el servidor: así el navegador lo intenta después. */
  async function enviarTodo() {
    const config = await leer('config');
    if (!config || !(await leer('cola'))?.length) return;
    let sesion = await permiso(config);
    if (!sesion) return;
    let algo = false;
    try {
      for (const p of await leer('cola')) {
        if (p.usuario_id && p.usuario_id !== sesion.user?.id) continue;
        sesion = (await permiso(config)) ?? sesion;
        const r = await fetch(`${config.url}/rest/v1/rpc/${p.fn ?? 'registrar_movimiento'}`, {
          method: 'POST',
          headers: {
            apikey: config.llave,
            Authorization: `Bearer ${sesion.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(p.args ?? { p: p.cuerpo }),
        });
        if (r.status === 401 || r.status === 408 || r.status === 429 || r.status >= 500)
          throw new Error('servidor');
        const error = r.ok ? null : ((await r.json().catch(() => null))?.message ?? 'otro');
        const listo = !error || error === p.hechoSi;
        await anotar(listo ? { id: p.solicitud_id } : { id: p.solicitud_id, error });
        await quitar(p.solicitud_id);
        algo = true;
      }
    } finally {
      if (algo) canal()?.postMessage('enviado');
    }
  }

  self.enviarCola = async () => {
    // Con la app a la vista lo hace ella, que además lo enseña.
    const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (ventanas.some((v) => v.visibilityState === 'visible')) return;
    if (!self.navigator.locks) return enviarTodo();
    return self.navigator.locks.request(BASE, enviarTodo);
  };

  self.addEventListener('sync', (e) => {
    if (e.tag !== ETIQUETA) return;
    e.waitUntil(
      self.enviarCola().catch(async (error) => {
        // Al tercer intento el navegador se rinde: se vuelve a pedir turno desde cero.
        if (e.lastChance) await self.registration.sync.register(ETIQUETA).catch(() => {});
        throw error;
      }),
    );
  });
})();
