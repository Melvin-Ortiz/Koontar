import { beforeAll, describe, expect, it } from 'vitest';

import {
  aB64,
  atender,
  autorizacion,
  cifrar,
  contenido,
  crearLlaves,
  deB64,
  mensajesDe,
  type AvisoPush,
  type Destino,
  type Llaves,
} from './logica';

const SECRETO = 'ab'.repeat(32);
const aviso = (n: number): AvisoPush => ({
  id: String(n),
  titulo: `Aviso ${n}`,
  cuerpo: 'Es mañana.',
  ruta: '/plan',
});

/** Un navegador de mentira: tiene su llave privada y abre lo que le llega. */
async function navegador() {
  const par = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
    'deriveBits',
  ])) as CryptoKeyPair;
  const publica = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const hkdf = async (
    s: Uint8Array<ArrayBuffer>,
    sal: Uint8Array<ArrayBuffer>,
    info: Uint8Array<ArrayBuffer>,
    n: number,
  ) =>
    new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: 'HKDF', hash: 'SHA-256', salt: sal, info },
        await crypto.subtle.importKey('raw', s, 'HKDF', false, ['deriveBits']),
        n * 8,
      ),
    );
  const txt = (s: string) => new TextEncoder().encode(s);
  return {
    llaves: { p256dh: aB64(publica), auth: aB64(auth) },
    abrir: async (b: Uint8Array<ArrayBuffer>) => {
      const sal = b.slice(0, 16);
      const suya = b.slice(21, 21 + b[20]!);
      const comun = new Uint8Array(
        await crypto.subtle.deriveBits(
          {
            name: 'ECDH',
            public: await crypto.subtle.importKey(
              'raw',
              suya,
              { name: 'ECDH', namedCurve: 'P-256' },
              false,
              [],
            ),
          },
          par.privateKey,
          256,
        ),
      );
      const info = new Uint8Array([...txt('WebPush: info\0'), ...publica, ...suya]);
      const base = await hkdf(comun, auth, info, 32);
      const llave = await hkdf(base, sal, txt('Content-Encoding: aes128gcm\0'), 16);
      const iv = await hkdf(base, sal, txt('Content-Encoding: nonce\0'), 12);
      const claro = new Uint8Array(
        await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv },
          await crypto.subtle.importKey('raw', llave, 'AES-GCM', false, ['decrypt']),
          b.slice(21 + b[20]!),
        ),
      );
      expect(claro.at(-1)).toBe(2);
      return new TextDecoder().decode(claro.slice(0, -1));
    },
  };
}

let llaves: Llaves;
beforeAll(async () => {
  llaves = await crearLlaves();
});

function servidor(destinos: Destino[], estados: number[] = []) {
  const pedidos: { url: string; init: RequestInit }[] = [];
  const llamadas: [string, Record<string, unknown>][] = [];
  return {
    pedidos,
    llamadas,
    e: {
      pedir: (async (url: string, init: RequestInit) => {
        pedidos.push({ url, init });
        return new Response(null, { status: estados.shift() ?? 201 });
      }) as unknown as typeof fetch,
      rpc: async (f: string, c: Record<string, unknown>) => {
        llamadas.push([f, c]);
        if (f === 'preparar_envio') return c.p_secreto === SECRETO ? llaves : null;
        return f === 'tomar_notificaciones' ? destinos : null;
      },
    },
  };
}
const pedido = (secreto = SECRETO) =>
  new Request('https://demo.test/notificar', {
    method: 'POST',
    headers: { 'x-koontar-secreto': secreto },
  });

describe('notificar', () => {
  it('cifra para un solo navegador', async () => {
    const n = await navegador();
    const otro = await navegador();
    const b = await cifrar('Tu tarjeta corta mañana, ¿la pagas?', n.llaves);
    expect(await n.abrir(b)).toBe('Tu tarjeta corta mañana, ¿la pagas?');
    await expect(otro.abrir(b)).rejects.toThrow();
  });

  it('firma para el servicio de ese navegador', async () => {
    const t = 1_798_500_000_000;
    const a = await autorizacion('https://web.push.apple.com/QABC', llaves, t);
    const [, jwt = '', k] = /^vapid t=([^,]+), k=(.+)$/.exec(a)!;
    const [cab = '', cuerpo = '', firma = ''] = jwt.split('.');
    expect(k).toBe(llaves.publica);
    const datos = JSON.parse(new TextDecoder().decode(deB64(cuerpo)));
    expect(datos.aud).toBe('https://web.push.apple.com');
    expect(datos.exp - t / 1000).toBeLessThanOrEqual(24 * 60 * 60);
    const publica = await crypto.subtle.importKey(
      'raw',
      deB64(llaves.publica),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    expect(
      await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        publica,
        deB64(firma),
        new TextEncoder().encode(`${cab}.${cuerpo}`),
      ),
    ).toBe(true);
  });

  it('junta los avisos cuando son muchos', () => {
    expect(mensajesDe([1, 2, 3].map(aviso))).toHaveLength(3);
    expect(mensajesDe([1, 2, 3, 4].map(aviso))).toEqual([
      { titulo: 'Tienes 4 avisos', cuerpo: 'Aviso 1, Aviso 2, Aviso 3, Aviso 4', ruta: '/avisos' },
    ]);
  });

  it('va armado para iPhone y con lo que leen los demás', () => {
    const c = JSON.parse(
      contenido({ titulo: 'Tu tarjeta corta', cuerpo: 'Es mañana.', ruta: '/cuenta/1?ver=corte' }),
    );
    // Con estas tres cosas mal, Safari lo toma por un mensaje común.
    expect(c.web_push).toBe(8030);
    expect(c.notification.title).toBe('Tu tarjeta corta');
    expect(c.notification.navigate).toBe('https://koontar.vercel.app/cuenta/1?ver=corte');
    expect(c).toMatchObject({ titulo: 'Tu tarjeta corta', ruta: '/cuenta/1?ver=corte' });
    for (const ruta of [null, '//malo.test', 'https://malo.test', '/\\malo.test'])
      expect(JSON.parse(contenido({ titulo: 'x', cuerpo: 'y', ruta })).notification.navigate).toBe(
        'https://koontar.vercel.app/avisos',
      );
  });

  it('cabe aunque todo venga largo', async () => {
    const [m] = mensajesDe([
      {
        id: '1',
        titulo: 'ñ'.repeat(300),
        cuerpo: 'ñ'.repeat(900),
        ruta: `/cuenta/${'a'.repeat(36)}`,
      },
    ]);
    const n = await navegador();
    expect((await cifrar(contenido(m!), n.llaves)).length).toBeLessThan(4096);
  });

  it('manda, reintenta una vez y olvida las direcciones muertas', async () => {
    const n = await navegador();
    const d = (token: string): Destino => ({
      token: `https://fcm.googleapis.com/${token}`,
      plataforma: 'web',
      llaves: n.llaves,
      avisos: [aviso(1)],
    });
    // El primero falla y pasa al segundo intento; el otro ya no existe.
    const s = servidor([d('uno')], [503, 201]);
    expect(await (await atender(pedido(), s.e)).json()).toEqual({
      enviados: 1,
      fallos: 0,
      quitados: 0,
    });
    const cuerpo = s.pedidos[1]!.init.body as Uint8Array<ArrayBuffer>;
    expect(JSON.parse(await n.abrir(cuerpo))).toMatchObject({
      titulo: 'Aviso 1',
      cuerpo: 'Es mañana.',
      ruta: '/plan',
    });
    const m = servidor([d('dos')], [410]);
    expect(await (await atender(pedido(), m.e)).json()).toMatchObject({ enviados: 0, quitados: 1 });
    expect(m.llamadas.at(-1)).toEqual([
      'olvidar_dispositivos',
      { p_tokens: ['https://fcm.googleapis.com/dos'] },
    ]);
  });

  it('un equipo con llaves dañadas no detiene a los demás', async () => {
    const n = await navegador();
    const s = servidor([
      {
        token: 'https://fcm.googleapis.com/a',
        plataforma: 'web',
        llaves: { p256dh: 'mala', auth: 'x' },
        avisos: [aviso(1)],
      },
      {
        token: 'https://fcm.googleapis.com/b',
        plataforma: 'web',
        llaves: n.llaves,
        avisos: [aviso(1)],
      },
    ]);
    expect(await (await atender(pedido(), s.e)).json()).toMatchObject({ enviados: 1, fallos: 1 });
  });

  it('sin el secreto no toma nada', async () => {
    for (const malo of ['', 'corto', 'cd'.repeat(32)]) {
      const s = servidor([]);
      expect((await atender(pedido(malo), s.e)).status).toBe(401);
      expect(s.llamadas.some(([f]) => f === 'tomar_notificaciones')).toBe(false);
    }
  });
});
