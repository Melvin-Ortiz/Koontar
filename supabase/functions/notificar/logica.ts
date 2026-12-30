// Manda los avisos pendientes a cada equipo, cifrados para él (Web Push: RFC 8291 y 8292).
// Aquí no se escribe ningún contenido en los registros.

export type Llaves = { publica: string; privada: string };
export type AvisoPush = { id: string; titulo: string; cuerpo: string; ruta: string | null };
export type Destino = {
  token: string;
  plataforma: 'web' | 'ios' | 'android';
  llaves: { p256dh: string; auth: string } | null;
  avisos: AvisoPush[];
};
export type Entorno = {
  pedir: typeof fetch;
  rpc: (funcion: string, cuerpo: Record<string, unknown>) => Promise<unknown>;
  ahora?: () => number;
};

/** Donde vive la app. También es el contacto que piden los servicios de notificaciones. */
const APP = 'https://koontar.vercel.app';
/** Si el equipo está apagado, el servicio guarda el mensaje medio día. */
const VIGENCIA = 12 * 60 * 60;
/** Más de tres a la vez se juntan en uno. */
const SUELTOS = 3;
const A_LA_VEZ = 20;

const utf8 = new TextEncoder();
type Bytes = Uint8Array<ArrayBuffer>;

export const aB64 = (b: ArrayBuffer | Bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
export const deB64 = (s: string): Bytes =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

function unir(...partes: Bytes[]): Bytes {
  const r = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of partes) {
    r.set(p, i);
    i += p.length;
  }
  return r;
}

export async function crearLlaves(): Promise<Llaves> {
  const par = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey('jwk', par.privateKey);
  return { publica: aB64(await crypto.subtle.exportKey('raw', par.publicKey)), privada: jwk.d! };
}

/** Demuestra al servicio de notificaciones que quien escribe es Koontar. */
export async function autorizacion(
  direccion: string,
  llaves: Llaves,
  ahora: number,
): Promise<string> {
  const punto = deB64(llaves.publica);
  const llave = await crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      x: aB64(punto.slice(1, 33)),
      y: aB64(punto.slice(33, 65)),
      d: llaves.privada,
    },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const parte = (o: unknown) => aB64(utf8.encode(JSON.stringify(o)));
  const cuerpo = `${parte({ typ: 'JWT', alg: 'ES256' })}.${parte({
    aud: new URL(direccion).origin,
    exp: Math.floor(ahora / 1000) + VIGENCIA,
    sub: APP,
  })}`;
  const firma = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    llave,
    utf8.encode(cuerpo),
  );
  return `vapid t=${cuerpo}.${aB64(firma)}, k=${llaves.publica}`;
}

async function derivar(secreto: Bytes, sal: Bytes, info: Bytes, largo: number) {
  const k = await crypto.subtle.importKey('raw', secreto, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt: sal, info },
      k,
      largo * 8,
    ),
  );
}

/** Solo el navegador de esa persona puede abrirlo. */
export async function cifrar(
  mensaje: string,
  equipo: { p256dh: string; auth: string },
): Promise<Bytes> {
  const suya = deB64(equipo.p256dh);
  const par = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
    'deriveBits',
  ])) as CryptoKeyPair;
  const nuestra = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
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
  const base = await derivar(
    comun,
    deB64(equipo.auth),
    unir(utf8.encode('WebPush: info\0'), suya, nuestra),
    32,
  );
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const llave = await derivar(base, sal, utf8.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await derivar(base, sal, utf8.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', llave, 'AES-GCM', false, ['encrypt']);
  const cifrado = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce },
      aes,
      // El 2 marca el final del único bloque.
      unir(utf8.encode(mensaje), new Uint8Array([2])),
    ),
  );
  const cabecera = new Uint8Array(21);
  cabecera.set(sal, 0);
  new DataView(cabecera.buffer).setUint32(16, 4096);
  cabecera[20] = nuestra.length;
  return unir(cabecera, nuestra, cifrado);
}

const corto = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export function mensajesDe(avisos: AvisoPush[]): Omit<AvisoPush, 'id'>[] {
  if (avisos.length <= SUELTOS)
    return avisos.map((a) => ({
      titulo: corto(a.titulo, 80),
      cuerpo: corto(a.cuerpo, 200),
      ruta: a.ruta,
    }));
  return [
    {
      titulo: `Tienes ${avisos.length} avisos`,
      cuerpo: corto(avisos.map((a) => a.titulo).join(', '), 200),
      ruta: '/avisos',
    },
  ];
}

const rutaSegura = (r: string | null) => (r && /^\/(?![/\\])[^\s\\]*$/.test(r) ? r : '/avisos');

/**
 * Lo que viaja, para los dos tipos de equipo a la vez. `web_push: 8030` es la notificación
 * declarativa de Apple (iOS 18.4 y macOS 15.5): el teléfono la muestra y la abre él solo, sin
 * despertar a la app, que es donde se perdían los toques. Los demás leen titulo, cuerpo y ruta
 * en apps/app/public/avisos-sw.js.
 */
export function contenido(m: Omit<AvisoPush, 'id'>): string {
  const ruta = rutaSegura(m.ruta);
  return JSON.stringify({
    web_push: 8030,
    notification: {
      title: m.titulo,
      body: m.cuerpo,
      lang: 'es',
      dir: 'ltr',
      tag: `${ruta}|${m.titulo}`,
      navigate: `${APP}${ruta}`,
    },
    titulo: m.titulo,
    cuerpo: m.cuerpo,
    ruta,
  });
}

type Resultado = 'enviado' | 'ya_no_existe' | 'fallo';

/** Una firma por servicio en cada envío: Apple no quiere una nueva por mensaje. */
type Firmar = (direccion: string) => Promise<string>;
function firmador(llaves: Llaves, ahora: number): Firmar {
  const hechas = new Map<string, Promise<string>>();
  return (direccion) => {
    const { origin } = new URL(direccion);
    const hay = hechas.get(origin) ?? autorizacion(direccion, llaves, ahora);
    hechas.set(origin, hay);
    return hay;
  };
}

async function enviar(d: Destino, mensaje: string, firmar: Firmar, e: Entorno): Promise<Resultado> {
  if (d.plataforma !== 'web' || !d.llaves) return 'fallo';
  try {
    const cuerpo = await cifrar(mensaje, d.llaves);
    const autoriza = await firmar(d.token);
    for (let intento = 0; ; intento++) {
      const r = await e.pedir(d.token, {
        method: 'POST',
        redirect: 'error',
        headers: {
          authorization: autoriza,
          'content-encoding': 'aes128gcm',
          'content-type': 'application/octet-stream',
          ttl: String(VIGENCIA),
          // Sin esto, un teléfono en reposo puede guardarla para más tarde.
          urgency: 'high',
        },
        body: cuerpo,
      });
      if (r.ok) return 'enviado';
      if (r.status === 404 || r.status === 410) return 'ya_no_existe';
      if (r.status < 500 || intento > 0) return 'fallo';
    }
  } catch {
    return 'fallo';
  }
}

const responder = (estado: number, cuerpo: Record<string, unknown>) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'content-type': 'application/json' },
  });

export async function atender(pedido: Request, e: Entorno): Promise<Response> {
  if (pedido.method !== 'POST') return responder(405, { error: 'metodo' });
  const secreto = pedido.headers.get('x-koontar-secreto') ?? '';
  if (!/^[0-9a-f]{64}$/.test(secreto)) return responder(401, { error: 'secreto' });
  try {
    const nuevas = await crearLlaves();
    const llaves = (await e.rpc('preparar_envio', {
      p_secreto: secreto,
      p_publica: nuevas.publica,
      p_privada: nuevas.privada,
    })) as Llaves | null;
    if (!llaves) return responder(401, { error: 'secreto' });

    const destinos = (await e.rpc('tomar_notificaciones', {})) as Destino[];
    const envios = destinos.flatMap((d) =>
      mensajesDe(d.avisos).map((m) => ({ d, m: contenido(m) })),
    );
    const firmar = firmador(llaves, e.ahora?.() ?? Date.now());
    const muertos = new Set<string>();
    const cuenta: Record<Resultado, number> = { enviado: 0, ya_no_existe: 0, fallo: 0 };
    for (let i = 0; i < envios.length; i += A_LA_VEZ) {
      const tanda = envios.slice(i, i + A_LA_VEZ);
      const rs = await Promise.all(tanda.map((x) => enviar(x.d, x.m, firmar, e)));
      rs.forEach((r, k) => {
        cuenta[r]++;
        if (r === 'ya_no_existe') muertos.add(tanda[k]!.d.token);
      });
    }
    if (muertos.size) await e.rpc('olvidar_dispositivos', { p_tokens: [...muertos] });
    return responder(200, {
      enviados: cuenta.enviado,
      fallos: cuenta.fallo,
      quitados: muertos.size,
    });
  } catch {
    return responder(500, { error: 'envio' });
  }
}
