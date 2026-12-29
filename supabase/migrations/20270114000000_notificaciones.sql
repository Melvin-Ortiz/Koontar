-- Notificaciones: los avisos que ya crea trabajo_avisos llegan al teléfono o la computadora
-- aunque Koontar esté cerrado. La función supabase/functions/notificar los cifra y los manda.

-- ------------------------------------------------------------------ dispositivos

-- En la web el "token" es la dirección que da el navegador, y viene con dos llaves públicas
-- para cifrar el mensaje: ni Google ni Apple pueden leerlo.
alter table public.dispositivos drop constraint dispositivos_token_check;
alter table public.dispositivos
  add constraint dispositivos_token_check check (char_length(token) between 10 and 1000),
  add column llaves jsonb,
  add constraint dispositivos_web_llaves check (plataforma <> 'web' or (
    jsonb_typeof(llaves -> 'p256dh') is not distinct from 'string'
    and jsonb_typeof(llaves -> 'auth') is not distinct from 'string'
    and char_length(llaves::text) < 400));

-- El servidor solo le escribe a los servicios de notificaciones de los navegadores.
create or replace function public._direccion_push(p text) returns boolean
language sql immutable set search_path = public as $$
  select p ~ '^https://(fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)/[A-Za-z0-9._~:/?#@!$&''()*+,;=%-]+$';
$$;
revoke execute on function public._direccion_push(text) from public, anon, authenticated;

drop function public.registrar_dispositivo(text, text);
create function public.registrar_dispositivo(p_token text, p_plataforma text, p_llaves jsonb default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.usuario_actual();
begin
  if p_plataforma = 'web' and not public._direccion_push(p_token) then
    raise exception 'dispositivo_invalido' using errcode = '22023';
  end if;
  delete from public.dispositivos where token = p_token and usuario_id <> v_uid;
  insert into public.dispositivos (usuario_id, token, plataforma, llaves)
  values (v_uid, p_token, p_plataforma, p_llaves)
  on conflict (usuario_id, token) do update
    set actualizado_en = now(), plataforma = excluded.plataforma, llaves = excluded.llaves;
  -- Diez equipos por persona: el más viejo sale.
  delete from public.dispositivos d where d.usuario_id = v_uid and d.token in (
    select token from public.dispositivos where usuario_id = v_uid
    order by actualizado_en desc, token offset 10);
end;
$$;
revoke execute on function public.registrar_dispositivo(text, text, jsonb) from public, anon;
grant execute on function public.registrar_dispositivo(text, text, jsonb) to authenticated;

-- Registrar pasa por la función, que comprueba la dirección. Quitar el propio, directo.
revoke insert, update on public.dispositivos from authenticated;

-- ------------------------------------------------------------------ envío

-- Una sola fila. Las llaves las crea la función la primera vez, así nadie tiene que copiarlas.
create table public.envio_notificaciones (
  unica boolean primary key default true check (unica),
  direccion text not null check (direccion ~ '^https://[a-z0-9.-]+/functions/v1/notificar$'),
  secreto text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  publica text,
  privada text,
  check ((publica is null) = (privada is null))
);
alter table public.envio_notificaciones enable row level security;
revoke all on public.envio_notificaciones from anon, authenticated;

-- La llave pública con la que un navegador se suscribe. Vacía: todavía no se puede.
create or replace function public.llave_notificaciones() returns text
language sql stable security definer set search_path = public as $$
  select publica from public.envio_notificaciones;
$$;
revoke execute on function public.llave_notificaciones() from public, anon;
grant execute on function public.llave_notificaciones() to authenticated;

-- Comprueba quién llama y entrega las llaves. Si no hay, guarda las que trae.
create or replace function public.preparar_envio(p_secreto text, p_publica text, p_privada text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v public.envio_notificaciones;
begin
  select * into v from public.envio_notificaciones for update;
  if v.secreto is null or p_secreto is distinct from v.secreto then
    return null;
  end if;
  if v.publica is null then
    update public.envio_notificaciones set publica = p_publica, privada = p_privada returning * into v;
  end if;
  return jsonb_build_object('publica', v.publica, 'privada', v.privada);
end;
$$;
revoke execute on function public.preparar_envio(text, text, text) from public, anon, authenticated;
grant execute on function public.preparar_envio(text, text, text) to service_role;

-- Toma los avisos que nadie ha enviado y dice a qué equipos van. Un aviso se toma una vez:
-- si dos envíos corren juntos, ninguno sale doble.
create or replace function public.tomar_notificaciones() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r jsonb;
begin
  with tomados as (
    update public.avisos set enviado_en = now()
    where id in (
      select id from public.avisos where enviado_en is null
      order by creado_en limit 2000 for update skip locked)
    returning id, espacio_id, tipo, titulo, cuerpo, ruta, leido_en, creado_en
  ),
  -- Lo ya leído o de ayer no interrumpe a nadie: se queda en la app.
  frescos as (
    select * from tomados where leido_en is null and creado_en > now() - interval '12 hours'
  ),
  destinos as (
    select d.token, d.plataforma, d.llaves,
      jsonb_agg(jsonb_build_object('id', a.id, 'titulo', a.titulo, 'cuerpo', a.cuerpo, 'ruta', a.ruta)
        order by a.creado_en, a.id) as avisos
    from frescos a
    join public.espacios e on e.id = a.espacio_id
    join public.espacio_miembros m on m.espacio_id = a.espacio_id
    join public.perfiles p on p.usuario_id = m.usuario_id
    join public.dispositivos d on d.usuario_id = m.usuario_id
    left join public.preferencias_avisos pa on pa.usuario_id = m.usuario_id and pa.tipo = a.tipo
    cross join lateral (select extract(hour from now() at time zone e.zona_horaria)::int as hora) h
    where coalesce(pa.activo, true) and coalesce(pa.push, true)
      and (p.silencio_desde is null or p.silencio_hasta is null or not (
        case when p.silencio_desde <= p.silencio_hasta
          then h.hora >= p.silencio_desde and h.hora < p.silencio_hasta
          else h.hora >= p.silencio_desde or h.hora < p.silencio_hasta end))
    group by d.token, d.plataforma, d.llaves
  )
  select coalesce(jsonb_agg(to_jsonb(destinos)), '[]'::jsonb) into r from destinos;
  return r;
end;
$$;
revoke execute on function public.tomar_notificaciones() from public, anon, authenticated;
grant execute on function public.tomar_notificaciones() to service_role;

-- El navegador dijo que esa dirección ya no existe.
create or replace function public.olvidar_dispositivos(p_tokens text[]) returns void
language sql security definer set search_path = public as $$
  delete from public.dispositivos where token = any (p_tokens);
$$;
revoke execute on function public.olvidar_dispositivos(text[]) from public, anon, authenticated;
grant execute on function public.olvidar_dispositivos(text[]) to service_role;

-- Cada hora, dos minutos después de crear los avisos. Sin nada pendiente no llama a nadie.
create or replace function public.trabajo_notificaciones(p_siempre boolean default false) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v public.envio_notificaciones;
begin
  select * into v from public.envio_notificaciones;
  if v.secreto is null or to_regnamespace('net') is null
     or not (p_siempre or exists (select 1 from public.avisos where enviado_en is null)) then
    return false;
  end if;
  execute 'select net.http_post(url := $1, headers := $2, body := $3, timeout_milliseconds := 30000)'
    using v.direccion,
      jsonb_build_object('content-type', 'application/json', 'x-koontar-secreto', v.secreto), '{}'::jsonb;
  return true;
end;
$$;
revoke execute on function public.trabajo_notificaciones(boolean) from public, anon, authenticated;

-- Se corre una vez, después de publicar la función:
--   select public.encender_notificaciones('https://<proyecto>.supabase.co');
create or replace function public.encender_notificaciones(p_proyecto text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into public.envio_notificaciones (direccion)
  values (rtrim(p_proyecto, '/') || '/functions/v1/notificar')
  on conflict (unica) do update set direccion = excluded.direccion;
  -- Lo viejo no sale de golpe el primer día.
  update public.avisos set enviado_en = now() where enviado_en is null;
  return public.trabajo_notificaciones(true);
end;
$$;
revoke execute on function public.encender_notificaciones(text) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('koontar-notificaciones', '12 * * * *', 'select public.trabajo_notificaciones()');
  end if;
end;
$$;

-- ------------------------------------------------------------------ orden

-- Funciones de antes que no fijaban dónde buscar las tablas.
alter function public.tg_actualizado() set search_path = public;
alter function public.usuario_actual() set search_path = public;
alter function public.tg_categoria_sistema() set search_path = public;
alter function public.es_pasivo(text) set search_path = public;
alter function public.tg_categoria_insert() set search_path = public;
alter function public._monto(text, text, boolean) set search_path = public;
alter function public.sumar_periodo(date, text, integer) set search_path = public;
alter function public._dia_del_mes(date, integer) set search_path = public;
alter function public._nombre_san(text) set search_path = public;
