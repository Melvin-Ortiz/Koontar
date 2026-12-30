-- Devoluciones: cuando una tienda o el banco devuelve una compra, el dinero entra a la cuenta
-- pero no es un ingreso. Se guarda como un movimiento de entrada con su categoría de gasto en
-- negativo, y así baja lo gastado en esa categoría en vez de subir lo que ganas.
alter table public.movimiento_categorias drop constraint movimiento_categorias_importe_base_check;
alter table public.movimiento_categorias add constraint movimiento_categorias_importe_base_check
  check (importe_base <> 0);

create or replace function public.es_devolucion(p_movimiento uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.movimientos m
    join public.movimiento_categorias x on x.movimiento_id = m.id
    where m.id = p_movimiento and m.tipo = 'ingreso' and x.importe_base < 0);
$$;
revoke execute on function public.es_devolucion(uuid) from public, anon, authenticated;

create or replace function public._escribir_libro(p_espacio uuid, p_mov uuid, p jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_tipo text := p ->> 'tipo';
  v_fecha date := (p ->> 'fecha')::date;
  v_base text;
  c_origen public.cuentas;
  c_destino public.cuentas;
  v_monto numeric;
  v_destino numeric;
  v_interes numeric := 0;
  v_tasa_o numeric;
  v_tasa_d numeric;
  v_base_o numeric;
  v_base_d numeric;
  v_cat uuid;
  v_cat_tipo text;
  d jsonb;
  v_suma numeric := 0;
  v_parte numeric;
  e text;
  -- Una devolución entra a la cuenta, pero no es un ingreso: baja lo gastado en su categoría.
  v_devuelve boolean := v_tipo = 'ingreso' and coalesce((p ->> 'devolucion')::boolean, false);
  v_signo int := case when v_devuelve then -1 else 1 end;
  v_tipo_cat text := case when v_devuelve then 'gasto' else v_tipo end;
begin
  select moneda_base into v_base from public.espacios where id = p_espacio;

  select * into c_origen from public.cuentas
  where espacio_id = p_espacio and id = (p ->> 'cuenta_id')::uuid;
  if c_origen.id is null then
    raise exception 'cuenta_invalida' using errcode = '22023';
  end if;
  if c_origen.archivada_en is not null and v_tipo <> 'apertura' then
    raise exception 'cuenta_archivada' using errcode = '22023';
  end if;

  v_monto := public._monto(p ->> 'monto', 'monto', v_tipo in ('ajuste', 'apertura'));

  -- Tasa de la cuenta de origen: la enviada para este movimiento o la vigente.
  if c_origen.moneda = v_base then
    v_tasa_o := 1;
  elsif p ? 'tasa' and nullif(p ->> 'tasa', '') is not null then
    if p ->> 'tasa' !~ '^\d{1,10}(\.\d{1,8})?$' or (p ->> 'tasa')::numeric <= 0 then
      raise exception 'tasa_invalida' using errcode = '22023';
    end if;
    v_tasa_o := (p ->> 'tasa')::numeric;
  else
    v_tasa_o := public.tasa_vigente(p_espacio, c_origen.moneda, v_fecha);
  end if;
  v_base_o := round(v_monto * v_tasa_o, 2);

  if v_tipo in ('transferencia', 'pago_deuda') then
    select * into c_destino from public.cuentas
    where espacio_id = p_espacio and id = (p ->> 'cuenta_destino_id')::uuid;
    if c_destino.id is null then
      raise exception 'cuenta_destino_invalida' using errcode = '22023';
    end if;
    if c_destino.id = c_origen.id then
      raise exception 'misma_cuenta' using errcode = '22023';
    end if;
    if c_destino.archivada_en is not null then
      raise exception 'cuenta_archivada' using errcode = '22023';
    end if;
    if v_tipo = 'pago_deuda' and not public.es_pasivo(c_destino.tipo) then
      raise exception 'destino_no_es_deuda' using errcode = '22023';
    end if;
    if v_tipo = 'pago_deuda' and nullif(p ->> 'interes', '') is not null then
      v_interes := btrim(p ->> 'interes')::numeric;
      if v_interes < 0 or v_interes >= v_monto then
        raise exception 'interes_invalido' using errcode = '22023';
      end if;
    end if;

    if c_destino.moneda = c_origen.moneda then
      v_destino := v_monto - v_interes;
      v_tasa_d := v_tasa_o;
      v_base_d := round(v_destino * v_tasa_d, 2);
    else
      -- Entre monedas, el importe que llega es obligatorio: es lo que dice el banco.
      v_destino := public._monto(p ->> 'monto_destino', 'monto_destino');
      if v_interes > 0 then
        raise exception 'interes_entre_monedas' using errcode = '22023';
      end if;
      v_tasa_d := round(v_base_o / v_destino, 8);
      v_base_d := v_base_o;
    end if;

    insert into public.partidas (espacio_id, movimiento_id, cuenta_id, importe, importe_base, tasa)
    values
      (p_espacio, p_mov, c_origen.id, -v_monto, -v_base_o, v_tasa_o),
      (p_espacio, p_mov, c_destino.id, v_destino, v_base_d, v_tasa_d);

    if v_interes > 0 then
      insert into public.movimiento_categorias (espacio_id, movimiento_id, categoria_id, importe_base)
      values (p_espacio, p_mov, public._categoria_sistema(p_espacio, 'intereses'),
              round(v_interes * v_tasa_o, 2));
    end if;
  else
    insert into public.partidas (espacio_id, movimiento_id, cuenta_id, importe, importe_base, tasa)
    values (
      p_espacio, p_mov, c_origen.id,
      case when v_tipo = 'gasto' then -v_monto else v_monto end,
      case when v_tipo = 'gasto' then -v_base_o else v_base_o end,
      v_tasa_o
    );

    if v_tipo in ('gasto', 'ingreso') then
      if jsonb_typeof(p -> 'divisiones') = 'array' and jsonb_array_length(p -> 'divisiones') > 0 then
        for d in select * from jsonb_array_elements(p -> 'divisiones') loop
          v_cat := (d ->> 'categoria_id')::uuid;
          v_parte := public._monto(d ->> 'monto', 'division');
          select tipo into v_cat_tipo from public.categorias
          where espacio_id = p_espacio and id = v_cat and archivada_en is null;
          if v_cat_tipo is distinct from v_tipo_cat then
            raise exception 'categoria_invalida' using errcode = '22023';
          end if;
          insert into public.movimiento_categorias (espacio_id, movimiento_id, categoria_id, importe_base)
          values (p_espacio, p_mov, v_cat, v_signo * round(v_parte * v_tasa_o, 2))
          on conflict (movimiento_id, categoria_id)
            do update set importe_base = movimiento_categorias.importe_base + excluded.importe_base;
          v_suma := v_suma + v_parte;
        end loop;
        if v_suma <> v_monto then
          raise exception 'division_no_cuadra' using errcode = '22023';
        end if;
        -- El redondeo a moneda base nunca deja un centavo suelto.
        update public.movimiento_categorias mc set importe_base = mc.importe_base + (
          v_signo * v_base_o - (select sum(importe_base) from public.movimiento_categorias where movimiento_id = p_mov)
        )
        where mc.movimiento_id = p_mov and mc.categoria_id = (
          select categoria_id from public.movimiento_categorias
          where movimiento_id = p_mov order by abs(importe_base) desc, categoria_id limit 1
        );
      else
        v_cat := coalesce(
          nullif(p ->> 'categoria_id', '')::uuid,
          public._categoria_sistema(p_espacio, 'sin_categoria')
        );
        select tipo into v_cat_tipo from public.categorias
        where espacio_id = p_espacio and id = v_cat and archivada_en is null;
        if v_cat_tipo is null then
          raise exception 'categoria_invalida' using errcode = '22023';
        end if;
        -- "Sin categoría" sirve para gastos e ingresos.
        if v_cat_tipo <> v_tipo_cat and v_cat <> public._categoria_sistema(p_espacio, 'sin_categoria') then
          raise exception 'categoria_invalida' using errcode = '22023';
        end if;
        insert into public.movimiento_categorias (espacio_id, movimiento_id, categoria_id, importe_base)
        values (p_espacio, p_mov, v_cat, v_signo * v_base_o);
      end if;
    end if;
  end if;

  if jsonb_typeof(p -> 'etiquetas') = 'array' then
    for e in select * from jsonb_array_elements_text(p -> 'etiquetas') loop
      insert into public.movimiento_etiquetas (espacio_id, movimiento_id, etiqueta_id)
      values (p_espacio, p_mov, e::uuid)
      on conflict do nothing;
    end loop;
  end if;
end;
$$;

create or replace function public.editar_movimiento(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  m public.movimientos;
  v_fecha date;
  v_tipo text;
  v_antes numeric;
  v_devuelve boolean;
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
  v_devuelve := coalesce((p ->> 'devolucion')::boolean, public.es_devolucion(p_id));
  -- Quien edita sin decir nada de las etiquetas las conserva.
  if not p ? 'etiquetas' then
    p := p || jsonb_build_object('etiquetas', coalesce((
      select jsonb_agg(etiqueta_id) from public.movimiento_etiquetas where movimiento_id = p_id), '[]'));
  end if;
  delete from public.partidas where movimiento_id = p_id;
  delete from public.movimiento_categorias where movimiento_id = p_id;
  delete from public.movimiento_etiquetas where movimiento_id = p_id;
  perform public._escribir_libro(m.espacio_id, p_id, p || jsonb_build_object('tipo', v_tipo, 'fecha', v_fecha,
    'devolucion', v_devuelve));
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

create or replace function public.resumen_periodo(p_espacio uuid, p_desde date, p_hasta date)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  r jsonb;
begin
  perform public.exigir_miembro(p_espacio);
  with mc as (
    select case when m.tipo = 'ingreso' and x.importe_base > 0 then 'ingreso' else 'gasto' end as ctipo, c.id as categoria_id, c.padre_id, c.grupo, sum(x.importe_base) as total,
      count(distinct m.id) as cantidad
    from public.movimiento_categorias x
    join public.movimientos m on m.id = x.movimiento_id
    join public.categorias c on c.id = x.categoria_id
    where x.espacio_id = p_espacio and m.estado = 'confirmado' and m.borrado_en is null
      and m.fecha between p_desde and p_hasta
      and m.tipo in ('gasto', 'ingreso', 'pago_deuda')
    group by 1, c.id, c.padre_id, c.grupo
  )
  select jsonb_build_object(
    'desde', p_desde,
    'hasta', p_hasta,
    'moneda', (select moneda_base from public.espacios where id = p_espacio),
    'ingresos', coalesce((select sum(total) from mc where ctipo = 'ingreso'), 0)::text,
    'gastos', coalesce((select sum(total) from mc where ctipo = 'gasto'), 0)::text,
    'neto', (coalesce((select sum(total) from mc where ctipo = 'ingreso'), 0)
      - coalesce((select sum(total) from mc where ctipo = 'gasto'), 0))::text,
    'fijos', coalesce((select sum(total) from mc where ctipo = 'gasto' and grupo = 'fijo'), 0)::text,
    'flexibles', coalesce((select sum(total) from mc where ctipo = 'gasto' and grupo is distinct from 'fijo'), 0)::text,
    'categorias', coalesce((select jsonb_agg(jsonb_build_object(
        'categoria_id', categoria_id, 'padre_id', padre_id, 'tipo', ctipo, 'total', total::text,
        'cantidad', cantidad) order by total desc) from mc), '[]'::jsonb),
    'movimientos', (select count(*) from public.movimientos m
      where m.espacio_id = p_espacio and m.estado = 'confirmado' and m.borrado_en is null
        and m.fecha between p_desde and p_hasta and m.tipo <> 'apertura'),
    'por_confirmar', (select count(*) from public.movimientos m
      where m.espacio_id = p_espacio and m.estado = 'por_confirmar' and m.borrado_en is null
        -- Los de este periodo: los de otro mes no tienen que ver con cerrarlo.
        and m.fecha between p_desde and p_hasta)
  ) into r;
  return r;
end;
$$;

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
      coalesce(sum(x.importe_base) filter (where m.tipo = 'ingreso' and x.importe_base > 0), 0) as ingresos,
      coalesce(sum(x.importe_base) filter (where m.tipo <> 'ingreso' or x.importe_base < 0), 0) as gastos
    from public.movimientos m
    join public.movimiento_categorias x on x.movimiento_id = m.id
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
    -- Lo devuelto resta de lo gastado.
    select v.id as viaje_id, m.id, m.fecha, m.tipo, -pa.importe_base as base,
      -sign(pa.importe) * case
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
    where (m.tipo = 'gasto' or public.es_devolucion(m.id)) and m.estado = 'confirmado' and m.borrado_en is null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', v.id, 'nombre', v.nombre, 'moneda', v.moneda, 'presupuesto', v.presupuesto::text,
    'desde', v.desde, 'hasta', v.hasta,
    'gastado', coalesce((select sum(monto) from g where viaje_id = v.id), 0)::text,
    'gastado_base', coalesce((select sum(base) from g where viaje_id = v.id), 0)::text,
    'gastado_hoy', coalesce((select sum(monto) from g where viaje_id = v.id
      and fecha = public.hoy_espacio(p_espacio)), 0)::text,
    'gastos', (select count(*) from g where viaje_id = v.id and tipo = 'gasto'),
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

-- ------------------------------------------------------------------ le debo a alguien

-- Lo que te prestó una persona: sube lo que le debes y, si el dinero entró a una cuenta tuya,
-- también esa cuenta. Es el espejo de anotar_me_deben.
create or replace function public.anotar_le_debo(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_espacio uuid := (p ->> 'espacio_id')::uuid;
  v_uid uuid := public.exigir_miembro(v_espacio);
  v_cuenta uuid := nullif(p ->> 'cuenta_id', '')::uuid;
  v_nombre text := left(btrim(coalesce(p ->> 'persona', '')), 40);
  v_monto numeric := public._monto(p ->> 'monto', 'monto');
  v_moneda text;
  v_deuda uuid;
  v_comun jsonb;
begin
  if v_uid is null or v_nombre = '' then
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

  select id into v_deuda from public.cuentas
  where espacio_id = v_espacio and tipo in ('otra_deuda', 'prestamo') and moneda = v_moneda
    and lower(nombre) = lower(v_nombre)
  order by archivada_en nulls first, creado_en limit 1;
  if v_deuda is null then
    v_deuda := public.crear_cuenta(jsonb_build_object(
      'espacio_id', v_espacio, 'tipo', 'otra_deuda', 'moneda', v_moneda, 'nombre', v_nombre));
  else
    update public.cuentas set archivada_en = null where id = v_deuda and archivada_en is not null;
  end if;

  v_comun := jsonb_build_object('espacio_id', v_espacio, 'solicitud_id', p ->> 'solicitud_id',
    'fecha', p ->> 'fecha', 'descripcion', p ->> 'descripcion', 'nota', p ->> 'nota');
  return public.registrar_movimiento(v_comun || case when v_cuenta is null
    then jsonb_build_object('tipo', 'ajuste', 'cuenta_id', v_deuda, 'monto', (-v_monto)::text)
    else jsonb_build_object('tipo', 'transferencia', 'cuenta_id', v_deuda, 'cuenta_destino_id', v_cuenta,
      'monto', v_monto::text) end);
end;
$$;
revoke execute on function public.anotar_le_debo(jsonb) from public, anon;
grant execute on function public.anotar_le_debo(jsonb) to authenticated;
