-- Programa el despacho de alertas (push + correo) llamando a la Edge Function
-- `despachar-alertas` desde pg_cron.
--
-- ── Sobre la service_role: el momento de evaluarlo explícitamente ────────
--
-- `DESIGN-fase5.md` decidió NO guardar la clave `service_role` en ningún sitio,
-- y dejó escrito que si una tarea futura necesitara saltarse RLS habría que
-- "evaluarlo explícitamente en ese momento, no reintroducirla por si acaso".
-- Este es ese momento, así que aquí queda el razonamiento:
--
--   · El despacho lee alertas de TODOS los espacios y envía a dispositivos de
--     usuarios que no tienen sesión abierta. Ninguna sesión de usuario puede
--     hacer eso: por definición necesita saltarse RLS.
--   · Las alternativas son peores. Un endpoint público que dispare el envío
--     es una URL que cualquiera puede golpear para bombardear a notificaciones.
--     Un cliente que dispare su propio envío al abrir la app no sirve: el punto
--     de una notificación es llegar CON la app cerrada.
--   · La clave NO se escribe en esta migración ni en ningún archivo del repo.
--     Vive en Supabase Vault, cifrada, y el trabajo la lee por su nombre. El
--     repositorio nunca la contiene.
--
-- ── Lo que hay que hacer UNA vez, a mano ─────────────────────────────────
--
-- En el SQL Editor de Supabase (no en un archivo del repo, no en un chat):
--
--   select vault.create_secret('<SERVICE_ROLE_KEY>', 'service_role_key');
--   select vault.create_secret('https://<ref>.supabase.co', 'url_proyecto');
--
-- Mientras esos secretos no existan, el trabajo se programa igual y no hace
-- nada: registra un aviso y sale. Las alertas siguen apareciendo dentro de la
-- app (canal in_app), que nunca dependió de esto.

create extension if not exists pg_net;
create extension if not exists pg_cron;

/**
 * Invoca la Edge Function de despacho.
 *
 * `pg_net` hace la petición de forma asíncrona: no bloquea el trabajo ni la
 * transacción esperando a que se envíen decenas de notificaciones.
 */
create or replace function fn_despachar_alertas()
returns void
language plpgsql
security definer
set search_path = public, vault, extensions
as $$
declare
  v_clave text;
  v_url text;
begin
  select decrypted_secret into v_clave
  from vault.decrypted_secrets where name = 'service_role_key';

  select decrypted_secret into v_url
  from vault.decrypted_secrets where name = 'url_proyecto';

  if v_clave is null or v_url is null then
    -- Estado esperado hasta que se guarden los secretos. No es un error: el
    -- canal in_app funciona igual y las alertas quedan pendientes de envío.
    raise notice 'Despacho de alertas sin configurar: faltan los secretos en Vault.';
    return;
  end if;

  perform net.http_post(
    url := v_url || '/functions/v1/despachar-alertas',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_clave
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end;
$$;

revoke execute on function fn_despachar_alertas() from public, anon, authenticated;

comment on function fn_despachar_alertas() is
  'Invoca la Edge Function despachar-alertas con la service_role guardada en Vault. No-op si los secretos no existen.';

-- 07:45 UTC = 03:45 en RD: quince minutos después del evaluador (07:30), para
-- que la bandeja ya tenga lo del día cuando salgan las notificaciones.
do $$
begin
  perform cron.unschedule('despachar-alertas-koontar')
  where exists (select 1 from cron.job where jobname = 'despachar-alertas-koontar');

  perform cron.schedule(
    'despachar-alertas-koontar',
    '45 7 * * *',
    $cron$select public.fn_despachar_alertas()$cron$
  );
exception
  when insufficient_privilege or undefined_table then
    raise notice 'pg_cron no disponible: el despacho de alertas queda sin programar.';
end;
$$;
