// Función de Supabase. Se publica con: supabase functions deploy notificar --no-verify-jwt
// (la llama la base cada hora, que no tiene sesión: se comprueba su secreto).
// No lleva secretos propios: las llaves se crean solas y viven en la base.
import { atender } from './logica.ts';

const env = (n: string) => Deno.env.get(n) ?? '';

async function rpc(funcion: string, cuerpo: Record<string, unknown>): Promise<unknown> {
  const llave = env('SUPABASE_SERVICE_ROLE_KEY');
  const r = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/${funcion}`, {
    method: 'POST',
    headers: {
      apikey: llave,
      authorization: `Bearer ${llave}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(cuerpo),
  });
  if (!r.ok) throw new Error('base');
  const texto = await r.text();
  return texto ? JSON.parse(texto) : null;
}

Deno.serve((pedido: Request) => atender(pedido, { pedir: fetch, rpc }));
