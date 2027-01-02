// Lo que la DGII tiene registrado de una factura electrónica. El código QR de la factura lleva a
// una página pública de la DGII, pero el navegador no la deja leer desde otra web: se pide aquí.
// Solo se consulta esa página, con la dirección armada de nuevo, y no se guarda nada.

export type Timbre = {
  /** "Aceptado", "Aceptado Condicional", "Rechazado"… como lo escribe la DGII. */
  estado: string;
  aceptada: boolean;
  comercio: string | null;
  rnc: string | null;
  comprador: string | null;
  ncf: string | null;
  /** AAAA-MM-DD */
  fecha: string | null;
  itbis: string | null;
  total: string | null;
};
export type Entorno = { pedir: typeof fetch };

const ESPERA = 12_000;
const MAX_PAGINA = 300_000;
const MAX_PEDIDO = 2_000;

const CABECERAS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
  'cache-control': 'no-store',
};

const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { ...CABECERAS, 'content-type': 'application/json' },
  });

// Los nombres como los escribe la DGII: su página los distingue.
const CAMPOS: Record<string, { nombre: string; forma: RegExp }> = {
  rncemisor: { nombre: 'RncEmisor', forma: /^\d{9}(?:\d{2})?$/ },
  rnccomprador: { nombre: 'RncComprador', forma: /^(?:\d{9}(?:\d{2})?)?$/ },
  encf: { nombre: 'ENCF', forma: /^E\d{12}$/i },
  fechaemision: { nombre: 'FechaEmision', forma: /^\d{2}-\d{2}-\d{4}$/ },
  montototal: { nombre: 'MontoTotal', forma: /^\d{1,13}(?:\.\d{1,2})?$/ },
  fechafirma: { nombre: 'FechaFirma', forma: /^\d{2}-\d{2}-\d{4}(?: \d{2}:\d{2}:\d{2})?$/ },
  codigoseguridad: { nombre: 'CodigoSeguridad', forma: /^[\w+/=-]{4,12}$/ },
};

/** La misma consulta, armada con lo que se reconoció. Cualquier otra dirección se rechaza. */
export function direccionSegura(texto: string): string | null {
  let u: URL;
  try {
    u = new URL(texto.trim());
  } catch {
    return null;
  }
  const de = /^\/ecf\/consultatimbre(fc)?\/?$/i.exec(u.pathname);
  const anfitrion = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || u.port || u.username || u.password || !de) return null;
  if (anfitrion !== (de[1] ? 'fc.dgii.gov.do' : 'ecf.dgii.gov.do')) return null;
  const partes: string[] = [];
  const vistos = new Set<string>();
  for (const par of u.search.slice(1).split('&')) {
    const i = par.indexOf('=');
    const clave = par.slice(0, i).toLowerCase();
    const campo = CAMPOS[clave];
    if (i < 1 || !campo || vistos.has(clave)) continue;
    let valor: string;
    try {
      // En el código de seguridad un "+" es un "+"; en la fecha de firma, un espacio.
      valor = decodeURIComponent(
        clave === 'fechafirma' ? par.slice(i + 1).replace(/\+/g, ' ') : par.slice(i + 1),
      ).trim();
    } catch {
      return null;
    }
    if (!campo.forma.test(valor)) return null;
    vistos.add(clave);
    partes.push(`${campo.nombre}=${encodeURIComponent(valor)}`);
  }
  if (!['rncemisor', 'encf', 'montototal', 'codigoseguridad'].every((c) => vistos.has(c)))
    return null;
  return de[1]
    ? `https://fc.dgii.gov.do/eCF/ConsultaTimbreFC?${partes.join('&')}`
    : `https://ecf.dgii.gov.do/ecf/ConsultaTimbre?${partes.join('&')}`;
}

const ENTIDADES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  ntilde: 'ñ',
  uuml: 'ü',
};
const sinEntidades = (t: string) =>
  t.replace(/&(?:#(\d{1,6})|#x([\da-f]{1,5})|([a-z]{2,8}));/gi, (todo, d, h, n: string) => {
    const c = d ? Number(d) : h ? parseInt(h, 16) : 0;
    if (c) return c < 0x110000 ? String.fromCodePoint(c) : '';
    const letra = ENTIDADES[n.toLowerCase()];
    return letra ? (/^[A-Z]/.test(n) ? letra.toUpperCase() : letra) : todo;
  });
const normal = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const ETIQUETAS: [keyof Timbre, RegExp][] = [
  ['rnc', /^rnc (?:del )?emisor$/],
  ['comercio', /^(?:razon social|nombre)(?: o razon social)? (?:del )?emisor$/],
  ['comprador', /^(?:razon social|nombre)(?: o razon social)? (?:del )?comprador$/],
  ['ncf', /^e ?ncf$/],
  ['fecha', /^fecha (?:de )?emision$/],
  ['itbis', /^total (?:de )?itbis$/],
  ['total', /^monto total$/],
  ['estado', /^estado$/],
];
const RE_OTRA = /^(?:rnc|razon social|fecha|codigo de|monto|total|tipo|e ?ncf|estado)\b/;

const dinero = (t: string): string | null => {
  const g = /(\d[\d,]*)(?:\.(\d{1,2}))?\s*$/.exec(t.trim());
  return g ? `${g[1]!.replace(/,/g, '')}.${(g[2] ?? '').padEnd(2, '0')}` : null;
};

/** Cada dato va en el elemento que sigue a su nombre, sea una tabla o una lista. */
export function leerPagina(html: string): Timbre | null {
  const textos = html
    .replace(/<(script|style|head)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .split(/<[^>]*>/)
    .flatMap((x) => {
      const t = sinEntidades(x).replace(/\s+/g, ' ').trim();
      // "Estado: Aceptado" en un solo elemento son dos.
      const g = /^([^:]{3,40}):\s*(.+)$/.exec(t);
      return g && ETIQUETAS.some(([, re]) => re.test(normal(g[1]!)))
        ? [g[1]!, g[2]!]
        : t && t !== ':'
          ? [t]
          : [];
    });
  const v: Partial<Record<keyof Timbre, string>> = {};
  textos.forEach((t, i) => {
    const campo = ETIQUETAS.find(([, re]) => re.test(normal(t)))?.[0];
    const valor = textos[i + 1];
    // Un dato vacío deja otro nombre detrás.
    if (!campo || v[campo] || !valor || RE_OTRA.test(normal(valor))) return;
    v[campo] = valor.slice(0, 120);
  });
  if (!v.estado || !v.ncf) return null;
  const rnc = (v.rnc ?? '').replace(/\D/g, '');
  const f = /^(\d{2})[-/](\d{2})[-/](\d{4})/.exec(v.fecha ?? '');
  return {
    estado: v.estado,
    aceptada: /^aceptad[oa]/i.test(v.estado),
    comercio: v.comercio ?? null,
    rnc: rnc.length === 9 || rnc.length === 11 ? rnc : null,
    comprador: v.comprador ?? null,
    ncf: /^E\d{12}$/i.test(v.ncf) ? v.ncf.toUpperCase() : null,
    fecha: f ? `${f[3]}-${f[2]}-${f[1]}` : null,
    itbis: v.itbis ? dinero(v.itbis) : null,
    total: v.total ? dinero(v.total) : null,
  };
}

/** La llave pública de la app también pasa la comprobación de Supabase: aquí se exige una sesión. */
function conSesion(pedido: Request): boolean {
  try {
    const medio = pedido.headers.get('authorization')!.split('.')[1]!;
    const datos = JSON.parse(atob(medio.replace(/-/g, '+').replace(/_/g, '/'))) as {
      role?: string;
    };
    return datos.role === 'authenticated';
  } catch {
    return false;
  }
}

async function bajar(direccion: string, { pedir }: Entorno): Promise<string | null> {
  const r = await pedir(direccion, {
    redirect: 'manual',
    signal: AbortSignal.timeout(ESPERA),
    headers: { accept: 'text/html', 'accept-language': 'es-DO,es;q=0.9' },
  });
  if (r.status !== 200 || !r.body) {
    await r.body?.cancel();
    return null;
  }
  const lector = r.body.getReader();
  const letras = new TextDecoder();
  let texto = '';
  let bytes = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) return texto + letras.decode();
    bytes += value.length;
    if (bytes > MAX_PAGINA) {
      await lector.cancel();
      return null;
    }
    texto += letras.decode(value, { stream: true });
  }
}

export async function atender(pedido: Request, entorno: Entorno): Promise<Response> {
  if (pedido.method === 'OPTIONS') return new Response(null, { status: 204, headers: CABECERAS });
  if (pedido.method !== 'POST') return responder({ error: 'metodo' }, 405);
  if (!conSesion(pedido)) return responder({ error: 'sesion' }, 401);
  let qr: unknown;
  try {
    const cuerpo = await pedido.text();
    if (cuerpo.length > MAX_PEDIDO) return responder({ error: 'pedido' }, 400);
    qr = (JSON.parse(cuerpo) as { qr?: unknown } | null)?.qr;
  } catch {
    return responder({ error: 'pedido' }, 400);
  }
  const direccion = typeof qr === 'string' ? direccionSegura(qr) : null;
  if (!direccion) return responder({ error: 'pedido' }, 400);
  try {
    const html = await bajar(direccion, entorno);
    if (html === null) return responder({ error: 'dgii' }, 502);
    // Sin los datos en la página, la DGII no conoce esa factura.
    return responder({ timbre: leerPagina(html) });
  } catch {
    return responder({ error: 'dgii' }, 502);
  }
}
