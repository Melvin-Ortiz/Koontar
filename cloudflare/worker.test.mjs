import { describe, expect, it, vi } from 'vitest';

import worker, { tasa } from './worker.mjs';

const pedir = vi.fn(async (url) =>
  Response.json(
    String(url).includes('BCRD')
      ? [
          {
            base: new URL(url).searchParams.get('base'),
            quote: 'DOP',
            rate: 60.5,
            date: '2026-12-28',
          },
        ]
      : [
          { base: 'USD', quote: 'DOP', rate: 60.4, date: '2026-12-28' },
          { base: 'USD', quote: 'EUR', rate: 0.9, date: '2026-12-28' },
        ],
  ),
);
const url = (x) => new URL(`https://koontar.com${x}`);

describe('la tasa del día en Cloudflare', () => {
  it('responde las tasas y las guarda seis horas', async () => {
    const guardado = new Map();
    const cache = {
      match: async (r) => guardado.get(r.url)?.clone(),
      put: async (r, x) => void guardado.set(r.url, x),
    };
    const ctx = { waitUntil: (p) => p };
    const r = await tasa(url('/api/tasa?base=DOP'), { pedir, cache, ctx });
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toContain('s-maxage=21600');
    expect((await r.json()).tasas.USD).toBe('60.5000');
    const veces = pedir.mock.calls.length;
    await tasa(url('/api/tasa?base=DOP&x=1'), { pedir, cache, ctx });
    expect(pedir.mock.calls.length).toBe(veces);
  });

  it('una moneda que no existe, sin fuente y otras direcciones', async () => {
    expect((await tasa(url('/api/tasa?base=XXX'), { pedir })).status).toBe(400);
    const caida = async () => new Response('', { status: 500 });
    expect((await tasa(url('/api/tasa'), { pedir: caida })).status).toBe(502);
    expect((await worker.fetch(new Request(url('/api/otra')), {}, {})).status).toBe(404);
    const post = new Request(url('/api/tasa'), { method: 'POST' });
    expect((await worker.fetch(post, {}, {})).status).toBe(405);
  });

  it('un trozo de una versión vieja no llega como página; una pantalla, sí', async () => {
    const env = { ASSETS: { fetch: async (r) => new Response(new URL(r.url).pathname) } };
    const trozo = new Request(url('/_expo/static/js/web/plan-viejo.js'));
    const r = await worker.fetch(trozo, env, {});
    expect(r.status).toBe(404);
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(await (await worker.fetch(new Request(url('/plan')), env, {})).text()).toBe('/');
  });
});
