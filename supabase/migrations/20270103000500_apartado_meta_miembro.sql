-- apartado_meta respondía con el id de una meta ajena: devolvía cuánto había apartado otra
-- persona. Ahora exige ser miembro del espacio de la meta. Las funciones del servidor que la
-- usan (mover_meta, indicadores) ya corren con la sesión de un miembro, y los trabajos
-- programados corren sin sesión.
create or replace function public.apartado_meta(p_meta uuid) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare
  v_espacio uuid;
begin
  select espacio_id into v_espacio from public.metas where id = p_meta;
  if v_espacio is null then
    return 0;
  end if;
  if auth.uid() is not null and not public.es_miembro(v_espacio) then
    raise exception 'sin_acceso' using errcode = '42501';
  end if;
  return coalesce((select sum(monto) from public.meta_aportes where meta_id = p_meta), 0);
end;
$$;
revoke execute on function public.apartado_meta(uuid) from public, anon;
grant execute on function public.apartado_meta(uuid) to authenticated, service_role;
