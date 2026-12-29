-- Fallos de la app: qué se rompió, en qué pantalla y en qué versión, para arreglarlo antes de que
-- alguien tenga que escribir a soporte. Se juntan los iguales y se cuentan. No se guarda quién,
-- ni cuándo le pasó a cada quien, ni ninguna cifra: la app los limpia y aquí se limpian otra vez.
create table public.fallos_app (
  id bigint generated always as identity primary key,
  huella text not null unique,
  version text not null check (char_length(version) <= 20),
  plataforma text not null check (plataforma in ('web', 'ios', 'android')),
  pantalla text not null check (char_length(pantalla) <= 80),
  mensaje text not null check (char_length(mensaje) <= 300),
  veces integer not null default 1,
  primera date not null default current_date,
  ultima date not null default current_date
);
alter table public.fallos_app enable row level security;
revoke all on public.fallos_app from anon, authenticated;

-- Quita lo que pueda ser de alguien: entre comillas, correos, identificadores y números.
create or replace function public.limpiar_fallo(p text) returns text
language sql immutable set search_path = public as $$
  select left(btrim(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(coalesce(p, ''), '"[^"]*"|''[^'']*''|`[^`]*`|«[^»]*»', '…', 'g'),
          '[^[:space:]]+@[^[:space:]]+', '…', 'g'),
        '[0-9a-f]{8}-[0-9a-f-]{27,}', '…', 'gi'),
      '[0-9][0-9.,]*', '0', 'g')
  ), 300);
$$;

create or replace function public.anotar_fallo(p_version text, p_plataforma text, p_pantalla text, p_mensaje text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_mensaje text := public.limpiar_fallo(p_mensaje);
  v_pantalla text := left(public.limpiar_fallo(p_pantalla), 80);
  v_huella text;
begin
  if auth.uid() is null or v_mensaje = '' or coalesce(p_plataforma, '') not in ('web', 'ios', 'android') then
    return;
  end if;
  v_huella := md5(concat_ws('|', left(p_version, 20), p_plataforma, v_pantalla, v_mensaje));
  update public.fallos_app set veces = veces + 1, ultima = current_date where huella = v_huella;
  if found then
    return;
  end if;
  -- Un tope: nadie puede llenar la base inventando fallos.
  if (select count(*) from public.fallos_app where primera = current_date) >= 200 then
    return;
  end if;
  insert into public.fallos_app (huella, version, plataforma, pantalla, mensaje)
  values (v_huella, coalesce(left(p_version, 20), ''), p_plataforma, v_pantalla, v_mensaje)
  on conflict (huella) do update set veces = fallos_app.veces + 1, ultima = current_date;
end;
$$;
revoke all on function public.limpiar_fallo(text) from public, anon, authenticated;
revoke all on function public.anotar_fallo(text, text, text, text) from public, anon;
grant execute on function public.anotar_fallo(text, text, text, text) to authenticated;
