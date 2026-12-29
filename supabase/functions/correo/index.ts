// Función de Supabase. Se publica con: supabase functions deploy correo --no-verify-jwt
// (la llama Resend, que no tiene sesión: se comprueba su firma).
// Secretos: RESEND_API_KEY y RESEND_WEBHOOK_SECRET. Los de Supabase los pone la plataforma.
import { atender } from './logica.ts';

const env = (n: string) => Deno.env.get(n) ?? '';

Deno.serve((pedido: Request) =>
  atender(pedido, {
    secreto: env('RESEND_WEBHOOK_SECRET'),
    llaveResend: env('RESEND_API_KEY'),
    pedir: fetch,
    guardar: async (c) => {
      const llave = env('SUPABASE_SERVICE_ROLE_KEY');
      const r = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/recibir_correo`, {
        method: 'POST',
        headers: {
          apikey: llave,
          authorization: `Bearer ${llave}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          p_token: c.token,
          p_de: c.de,
          p_asunto: c.asunto,
          p_texto: c.texto,
        }),
      });
      if (!r.ok) throw new Error('base');
      return (await r.json()) as string;
    },
  }),
);
