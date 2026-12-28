-- Se podía apartar en una meta más dinero del que existe (RD$ 5,000,000 con RD$ 45,000 en
-- las cuentas). Ahora lo apartado no pasa del saldo de la cuenta de la meta o de lo disponible.
create or replace function public.mover_meta(p_meta uuid, p_monto text, p_solicitud uuid default null,
  p_fecha date default null, p_nota text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  m public.metas;
  v numeric;
  v_uid uuid;
  v_actual numeric;
  v_tope numeric;
  v_usado numeric;
begin
  select * into m from public.metas where id = p_meta;
  if m.id is null or m.archivada_en is not null then
    raise exception 'meta_invalida' using errcode = '22023';
  end if;
  v_uid := public.exigir_miembro(m.espacio_id);
  v := public._monto(p_monto, 'monto', true);
  v_actual := public.apartado_meta(p_meta);
  if v_actual + v < 0 then
    raise exception 'retiro_mayor_que_apartado' using errcode = '22023';
  end if;
  -- No se aparta dinero que no existe: lo apartado no puede pasar del saldo de la cuenta de
  -- la meta o, si se aparta de lo disponible, del dinero de las cuentas para gastar.
  if v > 0 then
    if m.cuenta_id is not null then
      select coalesce(sum(s.valor_base), 0) into v_tope
      from public.saldos(m.espacio_id) s where s.cuenta_id = m.cuenta_id;
      select coalesce(sum(a.monto), 0) into v_usado
      from public.meta_aportes a join public.metas x on x.id = a.meta_id
      where x.cuenta_id = m.cuenta_id and x.archivada_en is null;
      if v_usado + v > greatest(v_tope, 0) then
        raise exception 'apartado_mayor_que_saldo' using errcode = '22023';
      end if;
    else
      select coalesce(sum(s.valor_base), 0) into v_tope
      from public.saldos(m.espacio_id) s where s.disponible and not s.archivada;
      v_usado := public._apartado_disponible(m.espacio_id);
      if v_usado + v > greatest(v_tope, 0) then
        raise exception 'apartado_mayor_que_disponible' using errcode = '22023';
      end if;
    end if;
  end if;
  insert into public.meta_aportes (espacio_id, meta_id, fecha, monto, nota, solicitud_id, creado_por)
  values (m.espacio_id, p_meta, coalesce(p_fecha, public.hoy_espacio(m.espacio_id)), v,
          nullif(left(btrim(coalesce(p_nota, '')), 200), ''), coalesce(p_solicitud, gen_random_uuid()), v_uid)
  on conflict (espacio_id, solicitud_id) do nothing;
  update public.metas set completada_en = case
      when public.apartado_meta(p_meta) >= objetivo then coalesce(completada_en, now()) else null end
  where id = p_meta;
end;
$$;
revoke execute on function public.mover_meta(uuid, text, uuid, date, text) from public, anon;
grant execute on function public.mover_meta(uuid, text, uuid, date, text) to authenticated;
