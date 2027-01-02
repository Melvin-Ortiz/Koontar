-- Apartar solo: la persona dice cuánto y cada cuánto, y Koontar lo aparta para su meta ese día.
alter table public.metas
  add column aparta_monto numeric(18, 2) check (aparta_monto > 0),
  add column aparta_cada text check (aparta_cada in ('semanal', 'quincenal', 'mensual')),
  add column aparta_proxima date,
  -- El día en que de verdad toca: un 31 cae el 28 en febrero y vuelve al 31 en marzo.
  add column aparta_dia smallint check (aparta_dia between 1 and 31),
  add constraint metas_aparta_completo check (
    (aparta_monto is null) = (aparta_cada is null) and (aparta_monto is null) = (aparta_proxima is null));
create index metas_aparta on public.metas (aparta_proxima)
  where aparta_proxima is not null and archivada_en is null;

-- Lo que se puede apartar todavía para una meta: lo apartado no pasa del saldo de su cuenta o,
-- si sale de lo disponible, del dinero de las cuentas para gastar.
create or replace function public._cabe_apartar(m public.metas) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare
  v_tope numeric;
  v_usado numeric;
begin
  if m.cuenta_id is not null then
    select coalesce(sum(s.valor_base), 0) into v_tope
    from public.saldos(m.espacio_id) s where s.cuenta_id = m.cuenta_id;
    select coalesce(sum(a.monto), 0) into v_usado
    from public.meta_aportes a join public.metas x on x.id = a.meta_id
    where x.cuenta_id = m.cuenta_id and x.archivada_en is null;
  else
    select coalesce(sum(s.valor_base), 0) into v_tope
    from public.saldos(m.espacio_id) s where s.disponible and not s.archivada;
    v_usado := public._apartado_disponible(m.espacio_id);
  end if;
  return greatest(v_tope, 0) - v_usado;
end;
$$;
revoke execute on function public._cabe_apartar(public.metas) from public, anon, authenticated;

create or replace function public.trabajo_apartados() returns void
language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
  m public.metas;
  v numeric;
  hoy date;
  vez date;
  n int := 0;
  errs int := 0;
  det jsonb := '[]';
begin
  insert into public.ejecuciones (trabajo) values ('apartados') returning id into v_id;
  for m in
    select x.* from public.metas x join public.espacios e on e.id = x.espacio_id
    where x.aparta_proxima <= (now() at time zone e.zona_horaria)::date
      and x.archivada_en is null
    for update of x skip locked
  loop
    begin
      hoy := public.hoy_espacio(m.espacio_id);
      -- Si el trabajo estuvo parado, lo de las fechas viejas no se junta: se aparta una vez.
      vez := m.aparta_proxima;
      while m.aparta_proxima <= hoy loop
        m.aparta_proxima := public._en_su_dia(
          public.sumar_periodo(m.aparta_proxima, m.aparta_cada, 1), m.aparta_cada, m.aparta_dia);
      end loop;
      -- Lo último que falta puede ser menos que lo de siempre.
      v := least(m.aparta_monto, m.objetivo - public.apartado_meta(m.id));
      if v > 0 and v > public._cabe_apartar(m) then
        insert into public.avisos (espacio_id, tipo, titulo, cuerpo, ruta, clave, fecha)
        values (m.espacio_id, 'meta_riesgo', m.nombre || ': no pudimos apartar',
          'No alcanzaba lo disponible. Apártalo cuando entre dinero.',
          '/meta/' || m.id, 'apartar_solo:' || m.id || ':' || vez, hoy)
        on conflict (espacio_id, clave) do nothing;
      elsif v > 0 then
        insert into public.meta_aportes (espacio_id, meta_id, fecha, monto, nota, solicitud_id)
        values (m.espacio_id, m.id, hoy, v, 'Apartado solo',
          -- De la meta y la fecha: correr dos veces no duplica.
          md5(m.id::text || vez::text)::uuid)
        on conflict (espacio_id, solicitud_id) do nothing;
        n := n + 1;
      end if;
      if public.apartado_meta(m.id) >= m.objetivo then
        update public.metas set completada_en = coalesce(completada_en, now()),
          aparta_monto = null, aparta_cada = null, aparta_proxima = null, aparta_dia = null
        where id = m.id;
      else
        update public.metas set aparta_proxima = m.aparta_proxima where id = m.id;
      end if;
    exception when others then
      errs := errs + 1;
      det := det || jsonb_build_object('meta', m.id, 'error', sqlerrm);
    end;
  end loop;
  update public.ejecuciones set fin = now(), procesados = n, errores = errs, detalle = det where id = v_id;
end;
$$;
revoke execute on function public.trabajo_apartados() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    -- Después de los pagos programados, que pueden traer el sueldo.
    perform cron.schedule('koontar-apartados', '8 * * * *', 'select public.trabajo_apartados()');
  end if;
end $$;
