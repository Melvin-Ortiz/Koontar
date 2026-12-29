-- Multimoneda: gastar en una moneda distinta a la de la cuenta, tarjetas con balance en dos
-- monedas, dinero prestado a personas y viajes con presupuesto en la moneda del destino.

-- ------------------------------------------------------------------ viajes

create table public.viajes (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references public.espacios on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 40),
  moneda text not null references public.monedas,
  -- En la moneda del destino.
  presupuesto numeric(18, 2) check (presupuesto > 0),
  desde date not null,
  hasta date not null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (espacio_id, id),
  check (hasta >= desde and hasta <= desde + 366)
);
create index viajes_espacio on public.viajes (espacio_id, desde desc);
create trigger viajes_actualizado before update on public.viajes
  for each row execute function public.tg_actualizado();
alter table public.viajes enable row level security;
create policy miembros_leen on public.viajes for select to authenticated
  using (espacio_id in (select public.mis_espacios()));
revoke all on public.viajes from anon, authenticated;
grant select on public.viajes to authenticated;

-- ------------------------------------------------------------------ monto original

-- Lo que decía el recibo cuando no era en la moneda de la cuenta. El libro no cambia: la
-- partida sigue en la moneda de la cuenta, con lo que cobró el banco.
alter table public.movimientos
  add column moneda_original text references public.monedas,
  add column monto_original numeric(18, 2) check (monto_original > 0),
  add column viaje_id uuid,
  add constraint movimientos_original_completo check ((moneda_original is null) = (monto_original is null)),
  add foreign key (espacio_id, viaje_id) references public.viajes (espacio_id, id) on delete set null (viaje_id);
create index movimientos_viaje on public.movimientos (viaje_id) where viaje_id is not null;

create or replace function public._escribir_original(p_espacio uuid, p_mov uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_moneda text := nullif(p ->> 'moneda_original', '');
  v_monto numeric;
  v_viaje uuid := nullif(p ->> 'viaje_id', '')::uuid;
begin
  if p ->> 'tipo' not in ('gasto', 'ingreso') then
    v_moneda := null;
    v_viaje := null;
  end if;
  if v_moneda is not null then
    if not exists (select 1 from public.monedas where codigo = v_moneda) then
      raise exception 'moneda_invalida' using errcode = '22023';
    end if;
    v_monto := public._monto(p ->> 'monto_original', 'monto_original');
    -- En la moneda de la cuenta no hay nada que recordar.
    if v_moneda = (select c.moneda from public.partidas pa join public.cuentas c on c.id = pa.cuenta_id
                   where pa.movimiento_id = p_mov limit 1) then
      v_moneda := null;
      v_monto := null;
    end if;
  end if;
  if v_viaje is not null and not exists (
    select 1 from public.viajes where espacio_id = p_espacio and id = v_viaje) then
    raise exception 'viaje_invalido' using errcode = '22023';
  end if;
  update public.movimientos set moneda_original = v_moneda, monto_original = v_monto, viaje_id = v_viaje
  where id = p_mov and (moneda_original is distinct from v_moneda
    or monto_original is distinct from v_monto or viaje_id is distinct from v_viaje);
end;
$$;
revoke execute on function public._escribir_original(uuid, uuid, jsonb) from public, anon, authenticated;

-- Igual que antes, más el monto original y el viaje.
create or replace function public.registrar_movimiento(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_espacio uuid := (p ->> 'espacio_id')::uuid;
  v_uid uuid := public.exigir_miembro(v_espacio);
  v_solicitud uuid := coalesce(nullif(p ->> 'solicitud_id', '')::uuid, gen_random_uuid());
  v_tipo text := p ->> 'tipo';
  v_fecha date := coalesce(nullif(p ->> 'fecha', '')::date, public.hoy_espacio(v_espacio));
  v_id uuid;
  v_p jsonb;
begin
  select id into v_id from public.movimientos
  where espacio_id = v_espacio and solicitud_id = v_solicitud;
  if v_id is not null then
    return v_id;
  end if;

  if v_tipo is null or v_tipo not in ('gasto', 'ingreso', 'transferencia', 'pago_deuda', 'ajuste') then
    raise exception 'tipo_invalido' using errcode = '22023';
  end if;
  perform public._validar_fecha(v_espacio, v_fecha);

  insert into public.movimientos (
    espacio_id, tipo, fecha, descripcion, comercio, nota, estado, solicitud_id, creado_por
  ) values (
    v_espacio, v_tipo, v_fecha,
    nullif(left(btrim(coalesce(p ->> 'descripcion', '')), 80), ''),
    nullif(left(btrim(coalesce(p ->> 'comercio', '')), 60), ''),
    nullif(left(btrim(coalesce(p ->> 'nota', '')), 500), ''),
    'confirmado', v_solicitud, v_uid
  )
  on conflict (espacio_id, solicitud_id) do nothing
  returning id into v_id;

  if v_id is null then
    -- Otra petición con la misma solicitud ganó la carrera.
    select id into v_id from public.movimientos
    where espacio_id = v_espacio and solicitud_id = v_solicitud;
    return v_id;
  end if;

  v_p := p || jsonb_build_object('fecha', v_fecha);
  perform public._escribir_libro(v_espacio, v_id, v_p);
  perform public._escribir_original(v_espacio, v_id, v_p);
  return v_id;
end;
$$;
revoke execute on function public.registrar_movimiento(jsonb) from public, anon;
grant execute on function public.registrar_movimiento(jsonb) to authenticated;

create or replace function public.editar_movimiento(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  m public.movimientos;
  v_fecha date;
  v_tipo text;
  v_antes numeric;
begin
  select * into m from public.movimientos where id = p_id;
  if m.id is null then
    raise exception 'movimiento_no_encontrado' using errcode = '22023';
  end if;
  perform public.exigir_miembro(m.espacio_id);
  if m.borrado_en is not null then
    raise exception 'movimiento_borrado' using errcode = '22023';
  end if;
  if public.periodo_cerrado(m.espacio_id, m.fecha) then
    raise exception 'periodo_cerrado' using errcode = '22023';
  end if;
  v_fecha := coalesce(nullif(p ->> 'fecha', '')::date, m.fecha);
  v_tipo := coalesce(nullif(p ->> 'tipo', ''), m.tipo);
  if m.tipo = 'apertura' and v_tipo <> 'apertura' then
    raise exception 'tipo_invalido' using errcode = '22023';
  end if;
  if m.tipo <> 'apertura' and v_tipo not in ('gasto', 'ingreso', 'transferencia', 'pago_deuda', 'ajuste') then
    raise exception 'tipo_invalido' using errcode = '22023';
  end if;
  perform public._validar_fecha(m.espacio_id, v_fecha);

  update public.movimientos set
    tipo = v_tipo,
    fecha = v_fecha,
    descripcion = case when p ? 'descripcion'
      then nullif(left(btrim(coalesce(p ->> 'descripcion', '')), 80), '') else descripcion end,
    comercio = case when p ? 'comercio'
      then nullif(left(btrim(coalesce(p ->> 'comercio', '')), 60), '') else comercio end,
    nota = case when p ? 'nota'
      then nullif(left(btrim(coalesce(p ->> 'nota', '')), 500), '') else nota end
  where id = p_id;

  select max(abs(importe)) into v_antes from public.partidas where movimiento_id = p_id;
  delete from public.partidas where movimiento_id = p_id;
  delete from public.movimiento_categorias where movimiento_id = p_id;
  delete from public.movimiento_etiquetas where movimiento_id = p_id;
  perform public._escribir_libro(m.espacio_id, p_id, p || jsonb_build_object('tipo', v_tipo, 'fecha', v_fecha));
  -- Quien edita sin decir nada del monto original (una versión anterior de la app) lo conserva
  -- solo si el cobro sigue siendo el mismo.
  if p ? 'moneda_original' or p ? 'viaje_id' or v_tipo not in ('gasto', 'ingreso')
     or v_antes is distinct from (select max(abs(importe)) from public.partidas where movimiento_id = p_id) then
    perform public._escribir_original(m.espacio_id, p_id,
      jsonb_build_object('viaje_id', m.viaje_id) || p || jsonb_build_object('tipo', v_tipo));
  end if;
  perform public._anotar(m.espacio_id, 'editar', 'movimiento', p_id);
end;
$$;
revoke execute on function public.editar_movimiento(uuid, jsonb) from public, anon;
grant execute on function public.editar_movimiento(uuid, jsonb) to authenticated;

-- Igual que antes, más el monto original, el viaje y su filtro.
create or replace function public.buscar_movimientos(p_espacio uuid, p jsonb default '{}')
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_lim int := least(greatest(coalesce((p ->> 'limite')::int, 50), 1), 200);
  v_texto text := nullif(btrim(coalesce(p ->> 'texto', '')), '');
  v_papelera boolean := coalesce((p ->> 'papelera')::boolean, false);
  v_cur jsonb := p -> 'cursor';
  filas jsonb;
  dias jsonb;
begin
  perform public.exigir_miembro(p_espacio);
  with base as (
    select m.*
    from public.movimientos m
    where m.espacio_id = p_espacio
      and m.tipo <> 'apertura'
      and (nullif(p ->> 'id', '') is not null
        or (case when v_papelera then m.borrado_en is not null else m.borrado_en is null end))
      and (nullif(p ->> 'id', '') is null or m.id = (p ->> 'id')::uuid)
      and (not coalesce((p ->> 'por_confirmar')::boolean, false) or m.estado = 'por_confirmar')
      and (p -> 'tipos' is null or m.tipo in (select jsonb_array_elements_text(p -> 'tipos')))
      and (nullif(p ->> 'desde', '') is null or m.fecha >= (p ->> 'desde')::date)
      and (nullif(p ->> 'hasta', '') is null or m.fecha <= (p ->> 'hasta')::date)
      and (nullif(p ->> 'cuenta_id', '') is null or exists (
        select 1 from public.partidas pa where pa.movimiento_id = m.id and pa.cuenta_id = (p ->> 'cuenta_id')::uuid))
      and (nullif(p ->> 'categoria_id', '') is null or exists (
        select 1 from public.movimiento_categorias x join public.categorias c on c.id = x.categoria_id
        where x.movimiento_id = m.id and (c.id = (p ->> 'categoria_id')::uuid or c.padre_id = (p ->> 'categoria_id')::uuid)))
      and (nullif(p ->> 'viaje_id', '') is null or m.viaje_id = (p ->> 'viaje_id')::uuid)
      and (nullif(p ->> 'etiqueta_id', '') is null or exists (
        select 1 from public.movimiento_etiquetas me where me.movimiento_id = m.id and me.etiqueta_id = (p ->> 'etiqueta_id')::uuid))
      and (v_texto is null
        or to_tsvector('spanish', coalesce(m.descripcion, '') || ' ' || coalesce(m.comercio, '') || ' ' || coalesce(m.nota, ''))
           @@ plainto_tsquery('spanish', v_texto)
        or m.descripcion ilike '%' || v_texto || '%' or m.comercio ilike '%' || v_texto || '%')
      and (v_cur is null or (m.fecha, m.creado_en, m.id) < (
        (v_cur ->> 'fecha')::date, (v_cur ->> 'creado_en')::timestamptz, (v_cur ->> 'id')::uuid))
    order by m.fecha desc, m.creado_en desc, m.id desc
    limit v_lim + 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id, 'tipo', b.tipo, 'fecha', b.fecha, 'descripcion', b.descripcion,
    'comercio', b.comercio, 'nota', b.nota, 'estado', b.estado, 'creado_en', b.creado_en,
    'borrado_en', b.borrado_en, 'recurrente_id', b.recurrente_id,
    'moneda_original', b.moneda_original, 'monto_original', b.monto_original::text, 'viaje_id', b.viaje_id,
    'partidas', (select jsonb_agg(jsonb_build_object('cuenta_id', pa.cuenta_id,
        'importe', pa.importe::text, 'importe_base', pa.importe_base::text) order by pa.importe)
      from public.partidas pa where pa.movimiento_id = b.id),
    'categorias', coalesce((select jsonb_agg(jsonb_build_object('categoria_id', x.categoria_id,
        'importe_base', x.importe_base::text) order by x.importe_base desc)
      from public.movimiento_categorias x where x.movimiento_id = b.id), '[]'::jsonb),
    'etiquetas', coalesce((select jsonb_agg(me.etiqueta_id)
      from public.movimiento_etiquetas me where me.movimiento_id = b.id), '[]'::jsonb)
  ) order by b.fecha desc, b.creado_en desc, b.id desc), '[]'::jsonb) into filas
  from base b;

  -- Totales del día completo para cada día de la página (no solo de las filas cargadas).
  select coalesce(jsonb_object_agg(d.fecha, jsonb_build_object(
    'ingresos', d.ingresos::text, 'gastos', d.gastos::text)), '{}'::jsonb) into dias
  from (
    select m.fecha,
      coalesce(sum(x.importe_base) filter (where c.tipo = 'ingreso'), 0) as ingresos,
      coalesce(sum(x.importe_base) filter (where c.tipo = 'gasto'), 0) as gastos
    from public.movimientos m
    join public.movimiento_categorias x on x.movimiento_id = m.id
    join public.categorias c on c.id = x.categoria_id
    where m.espacio_id = p_espacio and m.estado = 'confirmado' and m.borrado_en is null
      and m.fecha in (select (f ->> 'fecha')::date from jsonb_array_elements(filas) f)
    group by m.fecha
  ) d;

  return jsonb_build_object(
    'filas', case when jsonb_array_length(filas) > v_lim
      then (select jsonb_agg(f) from (select f from jsonb_array_elements(filas) with ordinality t(f, i) where i <= v_lim order by i) s)
      else filas end,
    'hay_mas', jsonb_array_length(filas) > v_lim,
    'dias', dias
  );
end;
$$;
revoke execute on function public.buscar_movimientos(uuid, jsonb) from public, anon;
grant execute on function public.buscar_movimientos(uuid, jsonb) to authenticated;

-- ------------------------------------------------------------------ tasa del día

alter table public.tasas_cambio drop constraint tasas_cambio_origen_check;
alter table public.tasas_cambio add constraint tasas_cambio_origen_check
  check (origen in ('persona', 'banco_central', 'mercado'));

create or replace function public.poner_tasa_del_dia(p_espacio uuid, p_moneda text, p_tasa text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  hoy date := public.hoy_espacio(p_espacio);
  v_antes numeric;
  v_nueva numeric;
  k int;
  -- El Banco Central publica el dólar y el euro en pesos; las demás son la referencia del mercado.
  v_origen text := case when p_moneda in ('USD', 'EUR') and exists (
    select 1 from public.espacios where id = p_espacio and moneda_base = 'DOP') then 'banco_central' else 'mercado' end;
begin
  perform public.exigir_miembro(p_espacio);
  if not (select tasa_automatica from public.espacios where id = p_espacio) then
    return false;
  end if;
  if p_tasa !~ '^\d{1,10}(\.\d{1,8})?$' or p_tasa::numeric <= 0 then
    raise exception 'tasa_invalida' using errcode = '22023';
  end if;
  v_nueva := p_tasa::numeric;
  select tasa into v_antes from public.tasas_cambio
  where espacio_id = p_espacio and moneda = p_moneda and fecha <= hoy order by fecha desc limit 1;
  -- Solo para monedas que la persona usa, y nunca un salto que no puede ser de un día a otro.
  if v_antes is null and not exists (
    select 1 from public.cuentas where espacio_id = p_espacio and moneda = p_moneda and archivada_en is null
  ) and not exists (
    select 1 from public.viajes where espacio_id = p_espacio and moneda = p_moneda
  ) then
    return false;
  end if;
  if v_antes is not null and (v_nueva > v_antes * 1.5 or v_nueva < v_antes / 1.5) then
    return false;
  end if;
  if v_antes = v_nueva then
    return false;
  end if;
  insert into public.tasas_cambio (espacio_id, moneda, fecha, tasa, origen)
  values (p_espacio, p_moneda, hoy, v_nueva, v_origen)
  on conflict (espacio_id, moneda, fecha) do update set tasa = excluded.tasa, origen = excluded.origen, creado_en = now()
    where tasas_cambio.origen <> 'persona';
  get diagnostics k = row_count;
  return k > 0;
end;
$$;
revoke execute on function public.poner_tasa_del_dia(uuid, text, text) from public, anon;
grant execute on function public.poner_tasa_del_dia(uuid, text, text) to authenticated;

-- ------------------------------------------------------------------ viajes: escribir y leer

-- p: id (para cambiarlo), espacio_id, nombre, moneda, presupuesto, desde, hasta
create or replace function public.guardar_viaje(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_espacio uuid := (p ->> 'espacio_id')::uuid;
  v_nombre text := btrim(coalesce(p ->> 'nombre', ''));
  v_desde date := nullif(p ->> 'desde', '')::date;
  v_hasta date := nullif(p ->> 'hasta', '')::date;
  v_presupuesto numeric;
begin
  perform public.exigir_miembro(v_espacio);
  if v_nombre = '' then
    raise exception 'nombre_requerido' using errcode = '22023';
  end if;
  if v_desde is null or v_hasta is null or v_hasta < v_desde or v_hasta > v_desde + 366 then
    raise exception 'fechas_viaje' using errcode = '22023';
  end if;
  if not exists (select 1 from public.monedas where codigo = p ->> 'moneda') then
    raise exception 'moneda_invalida' using errcode = '22023';
  end if;
  if nullif(btrim(coalesce(p ->> 'presupuesto', '')), '') is not null then
    v_presupuesto := public._monto(p ->> 'presupuesto', 'presupuesto');
  end if;
  if v_id is null then
    insert into public.viajes (espacio_id, nombre, moneda, presupuesto, desde, hasta)
    values (v_espacio, left(v_nombre, 40), p ->> 'moneda', v_presupuesto, v_desde, v_hasta)
    returning id into v_id;
  else
    update public.viajes set nombre = left(v_nombre, 40), moneda = p ->> 'moneda',
      presupuesto = v_presupuesto, desde = v_desde, hasta = v_hasta
    where id = v_id and espacio_id = v_espacio;
    if not found then
      raise exception 'viaje_invalido' using errcode = '22023';
    end if;
  end if;
  return v_id;
end;
$$;
revoke execute on function public.guardar_viaje(jsonb) from public, anon;
grant execute on function public.guardar_viaje(jsonb) to authenticated;

-- Borra el viaje; sus gastos se quedan en el libro.
create or replace function public.borrar_viaje(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_espacio uuid;
begin
  select espacio_id into v_espacio from public.viajes where id = p_id;
  if v_espacio is null then
    raise exception 'viaje_invalido' using errcode = '22023';
  end if;
  perform public.exigir_miembro(v_espacio);
  delete from public.viajes where id = p_id;
end;
$$;
revoke execute on function public.borrar_viaje(uuid) from public, anon;
grant execute on function public.borrar_viaje(uuid) to authenticated;

-- Cada viaje con lo gastado en la moneda del destino. Un gasto cuenta por lo que decía el
-- recibo; si se pagó en otra moneda, con la tasa de ese día. Sin tasa, se avisa y no suma.
create or replace function public.resumen_viajes(p_espacio uuid, p_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_base text;
  r jsonb;
begin
  perform public.exigir_miembro(p_espacio);
  select moneda_base into v_base from public.espacios where id = p_espacio;
  with v as (
    select * from public.viajes where espacio_id = p_espacio and (p_id is null or id = p_id)
  ),
  g as (
    select v.id as viaje_id, m.id, m.fecha, abs(pa.importe_base) as base,
      case
        when m.moneda_original = v.moneda then m.monto_original
        when c.moneda = v.moneda then abs(pa.importe)
        when v.moneda = v_base then abs(pa.importe_base)
        else round(abs(pa.importe_base) / (
          select t.tasa from public.tasas_cambio t where t.espacio_id = p_espacio and t.moneda = v.moneda
          order by (t.fecha <= m.fecha) desc, abs(t.fecha - m.fecha) limit 1), 2)
      end as monto
    from v
    join public.movimientos m on m.viaje_id = v.id and m.espacio_id = p_espacio
    join public.partidas pa on pa.movimiento_id = m.id
    join public.cuentas c on c.id = pa.cuenta_id
    where m.tipo = 'gasto' and m.estado = 'confirmado' and m.borrado_en is null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', v.id, 'nombre', v.nombre, 'moneda', v.moneda, 'presupuesto', v.presupuesto::text,
    'desde', v.desde, 'hasta', v.hasta,
    'gastado', coalesce((select sum(monto) from g where viaje_id = v.id), 0)::text,
    'gastado_base', coalesce((select sum(base) from g where viaje_id = v.id), 0)::text,
    'gastado_hoy', coalesce((select sum(monto) from g where viaje_id = v.id
      and fecha = public.hoy_espacio(p_espacio)), 0)::text,
    'gastos', (select count(*) from g where viaje_id = v.id),
    'sin_tasa', (select count(*) from g where viaje_id = v.id and monto is null),
    'categorias', case when p_id is null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('categoria_id', categoria_id, 'total', total::text) order by total desc)
      from (
        select x.categoria_id, round(sum(g.monto * x.importe_base / nullif(g.base, 0)), 2) as total
        from g join public.movimiento_categorias x on x.movimiento_id = g.id
        where g.viaje_id = v.id and g.monto is not null group by x.categoria_id
      ) k where total > 0), '[]'::jsonb) end
  ) order by v.desde desc, v.creado_en desc), '[]'::jsonb) into r
  from v;
  return r;
end;
$$;
revoke execute on function public.resumen_viajes(uuid, uuid) from public, anon;
grant execute on function public.resumen_viajes(uuid, uuid) to authenticated;

-- ------------------------------------------------------------------ tarjetas en dos monedas

-- El lado en otra moneda de una tarjeta es su propia cuenta (con su límite, su corte y su
-- pago) y apunta a la principal. Se muestran como una sola tarjeta.
alter table public.cuentas
  add column tarjeta_id uuid,
  add constraint cuentas_tarjeta_otra check (tarjeta_id is null or (tipo = 'tarjeta' and tarjeta_id <> id)),
  add foreign key (espacio_id, tarjeta_id) references public.cuentas (espacio_id, id) on delete set null (tarjeta_id);
create unique index cuentas_lado_tarjeta on public.cuentas (tarjeta_id, moneda)
  where tarjeta_id is not null and archivada_en is null;

create or replace function public.unir_tarjetas(p_una uuid, p_otra uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  a public.cuentas;
  b public.cuentas;
  x public.cuentas;
begin
  select * into a from public.cuentas where id = p_una;
  perform public.exigir_miembro(a.espacio_id);
  select * into b from public.cuentas where id = p_otra and espacio_id = a.espacio_id;
  if a.tipo <> 'tarjeta' or b.tipo is distinct from 'tarjeta' or a.moneda = b.moneda
     or a.archivada_en is not null or b.archivada_en is not null then
    raise exception 'tarjetas_no_se_unen' using errcode = '22023';
  end if;
  -- Manda la de la moneda principal; así el orden en que se unan da igual.
  if b.moneda = (select moneda_base from public.espacios where id = a.espacio_id) then
    x := a; a := b; b := x;
  end if;
  if a.tarjeta_id is not null or b.tarjeta_id is not null
     or exists (select 1 from public.cuentas where tarjeta_id = b.id and archivada_en is null)
     or exists (select 1 from public.cuentas where tarjeta_id = a.id and moneda = b.moneda and archivada_en is null) then
    raise exception 'tarjeta_ya_unida' using errcode = '22023';
  end if;
  update public.cuentas set tarjeta_id = a.id,
    institucion_id = coalesce(institucion_id, a.institucion_id),
    dia_corte = coalesce(dia_corte, a.dia_corte),
    dia_pago = coalesce(dia_pago, a.dia_pago)
  where id = b.id;
  perform public._anotar(a.espacio_id, 'unir', 'cuenta', a.id, jsonb_build_object('con', b.id));
end;
$$;
revoke execute on function public.unir_tarjetas(uuid, uuid) from public, anon;
grant execute on function public.unir_tarjetas(uuid, uuid) to authenticated;

create or replace function public.separar_tarjeta(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  c public.cuentas;
begin
  select * into c from public.cuentas where id = p_id;
  perform public.exigir_miembro(c.espacio_id);
  update public.cuentas set tarjeta_id = null where espacio_id = c.espacio_id and (id = p_id or tarjeta_id = p_id);
  perform public._anotar(c.espacio_id, 'separar', 'cuenta', p_id);
end;
$$;
revoke execute on function public.separar_tarjeta(uuid) from public, anon;
grant execute on function public.separar_tarjeta(uuid) to authenticated;

-- Agrega el lado en otra moneda de una tarjeta. p: moneda, saldo (lo que se debe), limite_credito, tasa
create or replace function public.agregar_lado_tarjeta(p_tarjeta uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  c public.cuentas;
  v_id uuid;
begin
  select * into c from public.cuentas where id = p_tarjeta;
  perform public.exigir_miembro(c.espacio_id);
  if c.tipo <> 'tarjeta' or c.moneda = p ->> 'moneda' then
    raise exception 'tarjetas_no_se_unen' using errcode = '22023';
  end if;
  v_id := public.crear_cuenta(jsonb_build_object(
    'espacio_id', c.espacio_id, 'tipo', 'tarjeta', 'moneda', p ->> 'moneda',
    'nombre', left(c.nombre, 36) || ' ' || (p ->> 'moneda'),
    'institucion_id', c.institucion_id, 'dia_corte', c.dia_corte, 'dia_pago', c.dia_pago,
    'pago_minimo_pct', c.pago_minimo_pct, 'tasa_anual', p ->> 'tasa_anual',
    'saldo', p ->> 'saldo', 'limite_credito', p ->> 'limite_credito', 'tasa', p ->> 'tasa'
  ));
  perform public.unir_tarjetas(c.id, v_id);
  return v_id;
end;
$$;
revoke execute on function public.agregar_lado_tarjeta(uuid, jsonb) from public, anon;
grant execute on function public.agregar_lado_tarjeta(uuid, jsonb) to authenticated;

-- ------------------------------------------------------------------ me deben

-- Lo que te debe una persona es una cuenta más: prestar es pasarle dinero y cobrar es
-- recibirlo de vuelta. Nada de eso es gasto ni ingreso, y tu patrimonio no se mueve.
alter table public.cuentas drop constraint cuentas_tipo_check;
alter table public.cuentas add constraint cuentas_tipo_check check (tipo in (
  'efectivo', 'banco', 'ahorro', 'tarjeta', 'prestamo', 'certificado', 'inversion',
  'bien', 'otra_deuda', 'san', 'por_cobrar'
));
create unique index cuentas_persona_nombre on public.cuentas (espacio_id, lower(nombre), moneda)
  where tipo = 'por_cobrar' and archivada_en is null;

create or replace function public._cuenta_persona(p_espacio uuid, p_nombre text, p_moneda text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_nombre text := left(btrim(coalesce(p_nombre, '')), 40);
  v_id uuid;
begin
  if v_nombre = '' then
    raise exception 'persona_requerida' using errcode = '22023';
  end if;
  select id into v_id from public.cuentas
  where espacio_id = p_espacio and tipo = 'por_cobrar' and moneda = p_moneda and lower(nombre) = lower(v_nombre)
  order by archivada_en nulls first limit 1;
  if v_id is null then
    v_id := public.crear_cuenta(jsonb_build_object(
      'espacio_id', p_espacio, 'tipo', 'por_cobrar', 'moneda', p_moneda, 'nombre', v_nombre));
  else
    update public.cuentas set archivada_en = null where id = v_id and archivada_en is not null;
  end if;
  return v_id;
end;
$$;
revoke execute on function public._cuenta_persona(uuid, text, text) from public, anon, authenticated;

-- Un préstamo o una cuenta que pagaste tú y se reparte. Tu parte es un gasto; la de cada
-- persona, lo que te debe. Repetir la misma solicitud no duplica nada.
-- p: espacio_id, solicitud_id, fecha, cuenta_id (null: ya te lo debían), moneda (sin cuenta),
--    total, mi_parte, categoria_id, descripcion, moneda_original, viaje_id,
--    partes [{persona, monto}], fecha_pago
create or replace function public.anotar_me_deben(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_espacio uuid := (p ->> 'espacio_id')::uuid;
  v_uid uuid := public.exigir_miembro(v_espacio);
  v_solicitud uuid := coalesce(nullif(p ->> 'solicitud_id', '')::uuid, gen_random_uuid());
  v_cuenta uuid := nullif(p ->> 'cuenta_id', '')::uuid;
  v_moneda text;
  v_total numeric := public._monto(p ->> 'total', 'total');
  v_mia numeric := 0;
  v_suma numeric := 0;
  v_monto numeric;
  v_comun jsonb;
  v_persona uuid;
  v_ids jsonb := '[]';
  d jsonb;
  k int := 0;
begin
  if v_uid is null or jsonb_typeof(p -> 'partes') is distinct from 'array'
     or jsonb_array_length(p -> 'partes') not between 1 and 20 then
    raise exception 'persona_requerida' using errcode = '22023';
  end if;
  if v_cuenta is not null then
    select moneda into v_moneda from public.cuentas where espacio_id = v_espacio and id = v_cuenta;
    if v_moneda is null then
      raise exception 'cuenta_invalida' using errcode = '22023';
    end if;
  else
    v_moneda := coalesce(nullif(p ->> 'moneda', ''), (select moneda_base from public.espacios where id = v_espacio));
  end if;
  if nullif(btrim(coalesce(p ->> 'mi_parte', '')), '') is not null and btrim(p ->> 'mi_parte') !~ '^0+(\.0+)?$' then
    v_mia := public._monto(p ->> 'mi_parte', 'mi_parte');
  end if;
  for d in select * from jsonb_array_elements(p -> 'partes') loop
    v_suma := v_suma + public._monto(d ->> 'monto', 'parte');
  end loop;
  if v_mia + v_suma <> v_total or (v_mia > 0 and v_cuenta is null) then
    raise exception 'division_no_cuadra' using errcode = '22023';
  end if;

  v_comun := jsonb_build_object('espacio_id', v_espacio, 'fecha', p ->> 'fecha',
    'descripcion', p ->> 'descripcion', 'nota', p ->> 'nota');
  if v_mia > 0 then
    v_ids := v_ids || to_jsonb(public.registrar_movimiento(v_comun || jsonb_build_object(
      'solicitud_id', v_solicitud, 'tipo', 'gasto', 'cuenta_id', v_cuenta, 'monto', v_mia::text,
      'categoria_id', p ->> 'categoria_id', 'viaje_id', p ->> 'viaje_id')));
  end if;
  for d in select * from jsonb_array_elements(p -> 'partes') loop
    k := k + 1;
    v_monto := public._monto(d ->> 'monto', 'parte');
    v_persona := public._cuenta_persona(v_espacio, d ->> 'persona', v_moneda);
    v_ids := v_ids || to_jsonb(public.registrar_movimiento(v_comun || jsonb_build_object(
      'solicitud_id', md5(v_solicitud::text || ':' || k)::uuid, 'monto', v_monto::text)
      || case when v_cuenta is null
        then jsonb_build_object('tipo', 'ajuste', 'cuenta_id', v_persona)
        else jsonb_build_object('tipo', 'transferencia', 'cuenta_id', v_cuenta, 'cuenta_destino_id', v_persona) end));
    if p ? 'fecha_pago' then
      update public.cuentas set fecha_vencimiento = nullif(p ->> 'fecha_pago', '')::date where id = v_persona;
    end if;
  end loop;
  return v_ids;
end;
$$;
revoke execute on function public.anotar_me_deben(jsonb) from public, anon;
grant execute on function public.anotar_me_deben(jsonb) to authenticated;

-- ------------------------------------------------------------------ exportar

create or replace function public.exportar_datos() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := public.usuario_actual();
  r jsonb;
begin
  select jsonb_build_object(
    'generado_en', now(),
    'perfil', (select to_jsonb(p) - 'usuario_id' from public.perfiles p where p.usuario_id = v_uid),
    'aceptaciones', (select coalesce(jsonb_agg(to_jsonb(a) - 'usuario_id'), '[]') from public.aceptaciones_legales a where a.usuario_id = v_uid),
    'espacios', (select coalesce(jsonb_agg(jsonb_build_object(
      'espacio', to_jsonb(e),
      'cuentas', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from public.cuentas c where c.espacio_id = e.id),
      'categorias', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from public.categorias c where c.espacio_id = e.id),
      'movimientos', (select coalesce(jsonb_agg(to_jsonb(m) || jsonb_build_object(
          'partidas', (select jsonb_agg(to_jsonb(pa) - 'espacio_id') from public.partidas pa where pa.movimiento_id = m.id),
          'categorias', (select jsonb_agg(to_jsonb(x) - 'espacio_id') from public.movimiento_categorias x where x.movimiento_id = m.id)
        )), '[]') from public.movimientos m where m.espacio_id = e.id),
      'importaciones', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.importaciones t where t.espacio_id = e.id),
      'facturas', (select coalesce(jsonb_agg(to_jsonb(t) - 'espacio_id'), '[]') from public.facturas t where t.espacio_id = e.id),
      'cortes_tarjeta', (select coalesce(jsonb_agg(to_jsonb(t) - 'espacio_id'), '[]') from public.cortes_tarjeta t where t.espacio_id = e.id),
      'numeros_cuenta', (select coalesce(jsonb_agg(to_jsonb(t) - 'espacio_id'), '[]') from public.numeros_cuenta t where t.espacio_id = e.id),
      'cobros_ignorados', (select coalesce(jsonb_agg(t.clave), '[]') from public.cobros_ignorados t where t.espacio_id = e.id),
      'correos_banco', (select coalesce(jsonb_agg(to_jsonb(t) - 'espacio_id'), '[]') from public.correos_banco t where t.espacio_id = e.id),
      'tasas_cambio', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.tasas_cambio t where t.espacio_id = e.id),
      'presupuestos', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.presupuestos t where t.espacio_id = e.id),
      'viajes', (select coalesce(jsonb_agg(to_jsonb(t) - 'espacio_id'), '[]') from public.viajes t where t.espacio_id = e.id),
      'metas', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.metas t where t.espacio_id = e.id),
      'aportes', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.meta_aportes t where t.espacio_id = e.id),
      'sanes', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.sanes t where t.espacio_id = e.id),
      'recurrentes', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.recurrentes t where t.espacio_id = e.id),
      'etiquetas', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.etiquetas t where t.espacio_id = e.id),
      'valoraciones', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.valoraciones t where t.espacio_id = e.id),
      'cierres', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.cierres t where t.espacio_id = e.id)
    )), '[]') from public.espacios e where e.id in (select espacio_id from public.espacio_miembros where usuario_id = v_uid))
  ) into r;
  return r;
end;
$$;
revoke execute on function public.exportar_datos() from public, anon;
grant execute on function public.exportar_datos() to authenticated;
