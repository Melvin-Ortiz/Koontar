// Lo único que corre en el servidor de Cloudflare: GET /api/tasa, con la misma lógica de
// api/tasa.mjs (la que usa Vercel), y lo que se pide y no existe como archivo.
import { MONEDAS, pedirTasas } from '../api/tasa.mjs';

const json = (estado, cuerpo, cabeceras = {}) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...cabeceras,
    },
  });

export async function tasa(url, { pedir = fetch, cache, ctx } = {}) {
  const base = url.searchParams.get('base') ?? 'DOP';
  if (!MONEDAS.includes(base)) return json(400, { error: 'moneda' });
  // La clave lleva solo la moneda: otros parámetros no abren copias nuevas.
  const clave = new Request(`${url.origin}/api/tasa?base=${base}`);
  const guardada = await cache?.match(clave);
  if (guardada) return guardada;
  const r = await pedirTasas(pedir, base);
  if (!r) return json(502, { error: 'sin_tasa' });
  // Cambia una vez al día: seis horas en la red de Cloudflare.
  const res = json(200, r, { 'Cache-Control': 'public, max-age=0, s-maxage=21600' });
  if (cache) ctx?.waitUntil(cache.put(clave, res.clone()));
  return res;
}

/** Carpetas de archivos: lo que falte ahí no es una pantalla. Igual que en vercel.json. */
const DE_ARCHIVOS = /^\/(_expo|assets|lector|api|correo)\//;

export default {
  async fetch(pedido, env, ctx) {
    const url = new URL(pedido.url);
    if (url.pathname === '/api/tasa') {
      if (pedido.method !== 'GET') return json(405, { error: 'metodo' }, { Allow: 'GET' });
      return tasa(url, { cache: globalThis.caches?.default, ctx });
    }
    if (DE_ARCHIVOS.test(url.pathname)) return json(404, { error: 'no_existe' });
    // Un navegador viejo no avisa que está abriendo una página: se le da la app igual.
    return env.ASSETS.fetch(new Request(new URL('/', url), pedido));
  },
};
