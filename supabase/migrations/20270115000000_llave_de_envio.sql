-- Las llamadas que llegan por la API de Supabase no pueden cambiar una tabla sin decir qué filas
-- (la extensión safeupdate). preparar_envio lo hacía, aunque la tabla tiene una sola fila, y las
-- llaves de las notificaciones no se guardaban. Es la misma función con su where.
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
    update public.envio_notificaciones set publica = p_publica, privada = p_privada
    where unica returning * into v;
  end if;
  return jsonb_build_object('publica', v.publica, 'privada', v.privada);
end;
$$;
