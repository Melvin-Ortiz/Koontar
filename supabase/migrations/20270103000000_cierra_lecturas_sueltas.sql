-- Tres lecturas internas quedaban abiertas a cualquier sesión: con el id de un espacio
-- ajeno devolvían su próximo cobro, su fecha local y su tasa del dólar. La app no las
-- llama directo; solo las usan otras funciones del servidor, que siguen pudiendo.
revoke execute on function public.proximo_cobro(uuid) from authenticated;
revoke execute on function public.hoy_espacio(uuid) from authenticated;
revoke execute on function public.tasa_vigente(uuid, text, date) from authenticated;

-- El espacio activo del perfil solo puede ser uno del que la persona es miembro.
create or replace function public.tg_perfil_espacio_activo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.espacio_activo is not null and not exists (
    select 1 from public.espacio_miembros
    where espacio_id = new.espacio_activo and usuario_id = new.usuario_id
  ) then
    raise exception 'sin_acceso' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.tg_perfil_espacio_activo() from public, anon, authenticated;
create trigger perfiles_espacio_activo
  before insert or update of espacio_activo on public.perfiles
  for each row execute function public.tg_perfil_espacio_activo();
