// Recibe los avisos del banco que la persona reenvía a su dirección de Koontar.
//
// Resend recibe el correo y llama aquí. Se comprueba su firma, se pide el contenido, se saca el
// texto y se guarda en la cola de esa persona. Nada se registra solo: ella lo revisa en la app.
// Aquí no se escribe ningún contenido en los registros.

export type Entorno = {
  /** whsec_…, de la página del webhook en Resend. */
  secreto: string;
  llaveResend: string;
  pedir: typeof fetch;
  /** Llama a recibir_correo en la base. */
  guardar: (c: { token: string; de: string; asunto: string; texto: string }) => Promise<string>;
  ahora?: () => number;
};

const TOLERANCIA = 5 * 60;
const codificar = new TextEncoder();

const deBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const aBase64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));

function iguales(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function firmar(
  secreto: string,
  id: string,
  t: string,
  cuerpo: string,
): Promise<string> {
  const llave = await crypto.subtle.importKey(
    'raw',
    deBase64(secreto.replace(/^whsec_/, '')),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return aBase64(await crypto.subtle.sign('HMAC', llave, codificar.encode(`${id}.${t}.${cuerpo}`)));
}

/** La firma de Resend (formato de Svix): nadie más puede llamar a esta función. */
export async function firmaValida(
  cabeceras: Headers,
  cuerpo: string,
  secreto: string,
  ahora: number,
): Promise<boolean> {
  const id = cabeceras.get('svix-id');
  const t = cabeceras.get('svix-timestamp');
  const firmas = cabeceras.get('svix-signature');
  if (!id || !t || !firmas || !/^\d+$/.test(t)) return false;
  if (Math.abs(ahora / 1000 - Number(t)) > TOLERANCIA) return false;
  const buena = await firmar(secreto, id, t, cuerpo);
  return firmas.split(' ').some((f) => {
    const [version, firma] = f.split(',');
    return version === 'v1' && !!firma && iguales(firma, buena);
  });
}

/** Las direcciones de 20 letras y números: con reenvío, la nuestra no siempre va en "Para". */
export function tokensDe(direcciones: readonly unknown[]): string[] {
  const salida = new Set<string>();
  for (const d of direcciones) {
    const g = typeof d === 'string' ? /(?:^|<|\s)([a-z0-9]{20})@/i.exec(d) : null;
    if (g) salida.add(g[1]!.toLowerCase());
  }
  return [...salida];
}

/** El correo en renglones de texto. Las tablas quedan con | entre celdas. */
export function textoDe(html: string | null | undefined, texto: string | null | undefined): string {
  const t = (texto ?? '').trim();
  if (!html) return t.slice(0, 20000);
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/<\/?(?:tr|p|div|br|table|li|h\d)\b[^>]*>/gi, '\n')
    .replace(/<\/?t[dh]\b[^>]*>/gi, ' | ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)))
    .replace(/&([aeiou])acute;/gi, (_, v: string) => `${v}\u0301`.normalize('NFC'))
    .replace(/&([nN])tilde;/g, (_, v: string) => (v === 'n' ? 'ñ' : 'Ñ'))
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, '&')
    .split('\n')
    .map((r) =>
      r
        .replace(/(?:\|\s*)+/g, '| ')
        .replace(/\s+/g, ' ')
        .replace(/^\s*\|\s*|\s*\|\s*$/g, '')
        .trim(),
    )
    .filter(Boolean)
    .join('\n')
    .slice(0, 20000);
}

const responder = (estado: number, que: string) =>
  new Response(JSON.stringify({ que }), {
    status: estado,
    headers: { 'content-type': 'application/json' },
  });

export async function atender(pedido: Request, e: Entorno): Promise<Response> {
  if (pedido.method !== 'POST') return responder(405, 'metodo');
  const cuerpo = await pedido.text();
  if (!(await firmaValida(pedido.headers, cuerpo, e.secreto, (e.ahora ?? Date.now)()))) {
    return responder(401, 'firma');
  }
  const evento = JSON.parse(cuerpo) as { type?: string; data?: { email_id?: string } };
  const id = evento.data?.email_id;
  if (evento.type !== 'email.received' || !id || !/^[\w-]{8,64}$/.test(id)) {
    return responder(200, 'otro_evento');
  }
  const r = await e.pedir(`https://api.resend.com/emails/receiving/${id}?html_format=cid`, {
    headers: { authorization: `Bearer ${e.llaveResend}` },
  });
  // Con un error, Resend vuelve a llamar más tarde.
  if (!r.ok) return responder(502, 'sin_contenido');
  const c = (await r.json()) as {
    from?: string;
    subject?: string;
    html?: string | null;
    text?: string | null;
    to?: unknown[];
    cc?: unknown[];
    bcc?: unknown[];
    received_for?: unknown[];
  };
  const [token] = tokensDe([
    ...(c.received_for ?? []),
    ...(c.to ?? []),
    ...(c.cc ?? []),
    ...(c.bcc ?? []),
  ]);
  if (!token) return responder(200, 'sin_buzon');
  const que = await e.guardar({
    token,
    de: c.from ?? '',
    asunto: c.subject ?? '',
    texto: textoDe(c.html, c.text),
  });
  return responder(200, que);
}
