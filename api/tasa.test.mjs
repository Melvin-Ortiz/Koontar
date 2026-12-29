import { describe, expect, it } from 'vitest';

import handler, { leerTasa, pedirTasas } from './tasa.mjs';

const fila = (base, rate) => [{ date: '2026-12-24', base, quote: 'DOP', rate }];

describe('tasa del Banco Central', () => {
  it('lee la respuesta y desconfía de lo raro', () => {
    expect(leerTasa(fila('USD', 60.9553), 'USD')).toEqual({ fecha: '2026-12-24', tasa: '60.9553' });
    expect(leerTasa(fila('USD', 0.6), 'USD')).toBeNull();
    expect(leerTasa(fila('EUR', 64), 'USD')).toBeNull();
    expect(leerTasa({ message: 'not found' }, 'USD')).toBeNull();
    expect(leerTasa([], 'USD')).toBeNull();
  });

  it('si falla una moneda, entrega la otra; si fallan las dos, nada', async () => {
    const pedir = async (u) =>
      u.includes('base=USD')
        ? new Response(JSON.stringify(fila('USD', 61)))
        : new Response('', { status: 500 });
    expect(await pedirTasas(pedir)).toMatchObject({ tasas: { USD: '61.0000' } });
    expect(
      await pedirTasas(async () => {
        throw new Error('sin red');
      }),
    ).toBeNull();
  });

  it('solo responde a GET', async () => {
    let estado = 0;
    const res = { setHeader() {}, status: (n) => ((estado = n), res), json: () => res };
    await handler({ method: 'POST' }, res);
    expect(estado).toBe(405);
  });
});
