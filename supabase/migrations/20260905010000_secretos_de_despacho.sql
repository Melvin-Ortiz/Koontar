-- Las Edge Functions leen sus secretos de Vault, no de variables de entorno.
--
-- ── El problema que resuelve ─────────────────────────────────────────────
--
-- El despachador leía sus claves con `Deno.env.get("VAPID_PRIVATE_KEY")`. Eso
-- reparte la configuración del sistema entre dos almacenes:
--
--   Vault                        service_role_key, url_proyecto
--   Edge Function → Secrets      VAPID_*, RESEND_API_KEY, CORREO_REMITENTE
--
-- Y el segundo solo se puede escribir con el CLI autenticado o desde el panel.
-- En la práctica eso significaba que poner en marcha las notificaciones exigía
-- copiar una clave privada a mano, pasándola por la terminal y el portapapeles.
-- Una clave privada que se ve es una clave privada que se filtra.
--
-- Con esto, TODO vive en Vault y se escribe por la conexión de Postgres:
-- `node scripts/vapid-a-vault.cjs` genera el par y lo guarda sin imprimirlo.
-- Queda un solo almacén y un solo sitio donde mirar cuando algo no llega.
--
-- ── Por qué una función y no leer la vista directamente ──────────────────
--
-- `vault.decrypted_secrets` vive en el esquema `vault`, que PostgREST no
-- expone. Una función `SECURITY DEFINER` es la vía normal, y además permite
-- acotar QUÉ se puede leer: la lista blanca de abajo hace que aunque alguien
-- consiguiera invocarla, no pueda sacar `service_role_key` por ella.
--
-- Esa lista es la diferencia entre "una RPC que lee un secreto concreto" y "una
-- RPC que lee cualquier secreto", que es una primitiva que no conviene tener
-- instalada aunque hoy esté bien protegida.

create or replace function fn_secreto_despacho(p_nombre text)
returns text
language plpgsql
stable
security definer
set search_path = public, vault
as $$
declare
  v_valor text;
begin
  -- Lista blanca explícita. `service_role_key` NO está: quien invoque esto ya
  -- la tiene, y no incluirla evita convertir esta función en un camino para
  -- extraerla si algún día el `grant` se relaja por error.
  if p_nombre not in ('vapid_public_key', 'vapid_private_key', 'vapid_subject',
                      'resend_api_key', 'correo_remitente') then
    raise exception 'Secreto no permitido para el despacho: %', p_nombre;
  end if;

  select decrypted_secret into v_valor
  from vault.decrypted_secrets where name = p_nombre;

  return v_valor;
end;
$$;

comment on function fn_secreto_despacho(text) is
  'Devuelve un secreto de despacho desde Vault. Lista blanca de nombres; service_role únicamente.';

-- Nadie más que el despachador. `service_role` es el único rol que la necesita
-- y el único que puede invocar Edge Functions con su propia clave.
revoke execute on function fn_secreto_despacho(text) from public, anon, authenticated;
grant execute on function fn_secreto_despacho(text) to service_role;
