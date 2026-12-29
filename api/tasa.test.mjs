import { describe, expect, it } from 'vitest';

import handler, { cruzar, leerTasa, pedirTasas } from './tasa.mjs';

const fila = (base, rate) => [{ date: '2026-12-24', base, quote: 'DOP', rate }];
const mercado = [
  ['DOP', 61],
  ['MXN', 18],
  ['COP', 3990],
  ['EUR', 0.87],
].map(([quote, rate]) => ({ date: '2026-12-26', base: 'USD', quote, rate }));

/** Frankfurter de mentira: `banco` responde a las oficiales y `todas` al resto. */
const fuente =
  ({ banco, todas }) =>
  async (u) => {
    if (!u.includes('providers=BCRD'))
      return todas ? json(todas) : new Response('', { status: 500 });
    const m = u.includes('base=USD') ? 'USD' : 'EUR';
    return banco[m] ? json(fila(m, banco[m])) : new Response('', { status: 500 });
  };
const json = (x) => new Response(JSON.stringify(x));

describe('tasa del Banco Central', () => {
  it('lee la respuesta y desconfía de lo raro', () => {
    expect(leerTasa(fila('USD', 60.9553), 'USD')).toEqual({ fecha: '2026-12-24', tasa: '60.9553' });
    expect(leerTasa(fila('USD', 0.6), 'USD')).toBeNull();
    expect(leerTasa(fila('EUR', 64), 'USD')).toBeNull();
    expect(leerTasa({ message: 'not found' }, 'USD')).toBeNull();
    expect(leerTasa([], 'USD')).toBeNull();
  });

  it('el dólar y el euro son los oficiales; las demás, del mercado', async () => {
    const r = await pedirTasas(fuente({ banco: { USD: 60.5, EUR: 70 }, todas: mercado }));
    expect(r).toMatchObject({ fecha: '2026-12-24', oficiales: ['USD', 'EUR'] });
    expect(r.tasas).toMatchObject({ USD: '60.5000', EUR: '70.0000', PAB: '60.5000' });
    expect(r.tasas.MXN).toBe((61 / 18).toFixed(8));
    expect(r.tasas.DOP).toBeUndefined();
  });

  it('si falla una parte, entrega la otra; si falla todo, nada', async () => {
    expect(await pedirTasas(fuente({ banco: { USD: 61 } }))).toMatchObject({
      oficiales: ['USD'],
      tasas: { USD: '61.0000' },
    });
    const soloMercado = await pedirTasas(fuente({ banco: {}, todas: mercado }));
    expect(soloMercado).toMatchObject({ oficiales: [], fuente: 'Referencia del mercado' });
    expect(soloMercado.tasas.USD).toBe('61.0000');
    expect(
      await pedirTasas(async () => {
        throw new Error('sin red');
      }),
    ).toBeNull();
  });
});

describe('tasas en otra moneda principal', () => {
  it('cruza contra el dólar', () => {
    const r = cruzar(mercado, 'MXN');
    expect(r.fecha).toBe('2026-12-26');
    expect(r.tasas.USD).toBe('18.0000');
    expect(r.tasas.DOP).toBe((18 / 61).toFixed(8));
    expect(r.tasas.COP).toBe((18 / 3990).toFixed(8));
  });

  it('deja fuera lo que no es una tasa', () => {
    const raro = [
      ...mercado,
      { date: '2026-12-26', base: 'USD', quote: 'GBP', rate: -1 },
      { date: '2026-12-26', base: 'USD', quote: 'XXX', rate: 5 },
    ];
    const r = cruzar(raro, 'DOP');
    expect(r.tasas.GBP).toBeUndefined();
    expect(r.tasas.XXX).toBeUndefined();
    expect(cruzar({ message: 'no' }, 'DOP')).toBeNull();
    expect(cruzar([], 'DOP')).toBeNull();
  });
});

it('solo responde a GET y a monedas que Koontar conoce', async () => {
  const pedir = async (req) => {
    let estado = 0;
    const res = { setHeader() {}, status: (n) => ((estado = n), res), json: () => res };
    await handler(req, res);
    return estado;
  };
  expect(await pedir({ method: 'POST', url: '/api/tasa' })).toBe(405);
  expect(await pedir({ method: 'GET', url: '/api/tasa?base=ZZZ' })).toBe(400);
});
