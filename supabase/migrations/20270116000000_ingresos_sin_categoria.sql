-- Un ingreso sin categoría contaba como gasto. "Sin categoría" es una categoría de gasto que
-- también usan los ingresos, y los totales miraban el tipo de la categoría, no el del movimiento:
-- un depósito importado del banco sin clasificar subía lo gastado y bajaba lo que entró. Ahora
-- decide el movimiento. Son las mismas funciones; solo cambia de dónde sale el tipo.

create or replace function public.resumen_periodo(p_espacio uuid, p_desde date, p_hasta date)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  r jsonb;
begin
  perform public.exigir_miembro(p_espacio);
  with mc as (
    select case when m.tipo = 'ingreso' then 'ingreso' else 'gasto' end as ctipo, c.id as categoria_id, c.padre_id, c.grupo, sum(x.importe_base) as total,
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
      where m.espacio_id = p_espacio and m.estado = 'por_confirmar' and m.borrado_en is null)
  ) into r;
  return r;
end;
$$;

create or replace function public.serie_mensual(p_espacio uuid, p_meses int default 12)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  hoy date;
  r jsonb;
begin
  perform public.exigir_miembro(p_espacio);
  hoy := public.hoy_espacio(p_espacio);
  with meses as (
    select (date_trunc('month', hoy) - make_interval(months => g))::date as mes
    from generate_series(0, least(greatest(p_meses, 1), 36) - 1) g
  ),
  t as (
    select date_trunc('month', m.fecha)::date as mes, case when m.tipo = 'ingreso' then 'ingreso' else 'gasto' end as tipo, sum(x.importe_base) as total
    from public.movimiento_categorias x
    join public.movimientos m on m.id = x.movimiento_id
    where x.espacio_id = p_espacio and m.estado = 'confirmado' and m.borrado_en is null
      and m.fecha >= (select min(mes) from meses)
      and m.tipo in ('gasto', 'ingreso', 'pago_deuda')
    group by 1, 2
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'mes', meses.mes,
    'ingresos', coalesce((select total from t where t.mes = meses.mes and tipo = 'ingreso'), 0)::text,
    'gastos', coalesce((select total from t where t.mes = meses.mes and tipo = 'gasto'), 0)::text
  ) order by meses.mes), '[]'::jsonb) into r
  from meses;
  return r;
end;
$$;

create or replace function public.presupuesto_mes(p_espacio uuid, p_periodo date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_ini date := date_trunc('month', p_periodo)::date;
  v_fin date := (date_trunc('month', p_periodo) + interval '1 month - 1 day')::date;
  r jsonb;
  res jsonb;
begin
  perform public.exigir_miembro(p_espacio);
  res := public.resumen_periodo(p_espacio, v_ini, v_fin);
  with recursive cadena as (
    -- Arrastre: se recorre hacia atrás mientras el mes anterior tenga la categoría con arrastre.
    select pr.categoria_id, pr.periodo, pr.monto, 0 as nivel
    from public.presupuestos pr
    where pr.espacio_id = p_espacio and pr.periodo = (v_ini - interval '1 month')::date and pr.arrastre
    union all
    select pr.categoria_id, pr.periodo, pr.monto, ca.nivel + 1
    from cadena ca
    join public.presupuestos pr on pr.espacio_id = p_espacio and pr.categoria_id = ca.categoria_id
      and pr.periodo = (ca.periodo - interval '1 month')::date and pr.arrastre
    where ca.nivel < 23
  ),
  gasto_mes as (
    select x.categoria_id, date_trunc('month', m.fecha)::date as periodo, sum(x.importe_base) as total
    from public.movimiento_categorias x
    join public.movimientos m on m.id = x.movimiento_id
    where x.espacio_id = p_espacio and m.estado = 'confirmado' and m.borrado_en is null
      and m.tipo <> 'ingreso'
      and m.fecha >= v_ini - interval '24 months' and m.fecha <= v_fin
    group by 1, 2
  ),
  arrastres as (
    select ca.categoria_id, sum(ca.monto - coalesce(g.total, 0)) as arrastre
    from cadena ca
    left join gasto_mes g on g.categoria_id = ca.categoria_id and g.periodo = ca.periodo
    group by ca.categoria_id
  ),
  lineas as (
    select c.id as categoria_id, c.padre_id, c.grupo, c.tipo,
      coalesce(pr.monto, 0) as planificado,
      coalesce(pr.arrastre, false) as tiene_arrastre,
      coalesce(a.arrastre, 0) as arrastre,
      coalesce(g.total, 0) as gastado
    from public.categorias c
    left join public.presupuestos pr on pr.espacio_id = p_espacio and pr.periodo = v_ini and pr.categoria_id = c.id
    left join arrastres a on a.categoria_id = c.id
    left join gasto_mes g on g.categoria_id = c.id and g.periodo = v_ini
    where c.espacio_id = p_espacio and c.tipo = 'gasto' and c.archivada_en is null
      and (pr.monto is not null or g.total is not null or a.arrastre is not null)
  )
  select jsonb_build_object(
    'periodo', v_ini,
    'metodo', (select metodo_presupuesto from public.espacios where id = p_espacio),
    'ingresos', res -> 'ingresos',
    'gastos', res -> 'gastos',
    'ingreso_esperado', (select ingreso_esperado::text from public.planes where espacio_id = p_espacio and periodo = v_ini),
    'reparto', (select reparto from public.planes where espacio_id = p_espacio and periodo = v_ini),
    'planificado', coalesce((select sum(planificado) from lineas), 0)::text,
    'por_asignar', (coalesce((res ->> 'ingresos')::numeric, 0)
      - coalesce((select sum(planificado) from lineas), 0))::text,
    'lineas', coalesce((select jsonb_agg(jsonb_build_object(
        'categoria_id', categoria_id, 'padre_id', padre_id, 'grupo', grupo,
        'planificado', planificado::text, 'arrastre', arrastre::text, 'tiene_arrastre', tiene_arrastre,
        'gastado', gastado::text, 'disponible', (planificado + arrastre - gastado)::text)
        order by grupo nulls last, gastado desc) from lineas), '[]'::jsonb)
  ) into r;
  return r;
end;
$$;

create or replace function public.indicadores(p_espacio uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  hoy date;
  ini3 date;
  r jsonb;
begin
  perform public.exigir_miembro(p_espacio);
  hoy := public.hoy_espacio(p_espacio);
  ini3 := (date_trunc('month', hoy) - interval '3 months')::date;
  with t as (
    select case when m.tipo = 'ingreso' then 'ingreso' else 'gasto' end as tipo, sum(x.importe_base) as total, count(distinct date_trunc('month', m.fecha)) as meses
    from public.movimiento_categorias x
    join public.movimientos m on m.id = x.movimiento_id
    where x.espacio_id = p_espacio and m.estado = 'confirmado' and m.borrado_en is null
      and m.fecha >= ini3 and m.fecha < date_trunc('month', hoy)
      and m.tipo in ('gasto', 'ingreso', 'pago_deuda')
    group by 1
  ),
  s as (select * from public.saldos(p_espacio) where not archivada)
  select jsonb_build_object(
    'meses_con_datos', (select count(distinct date_trunc('month', fecha)) from public.movimientos
       where espacio_id = p_espacio and tipo <> 'apertura' and borrado_en is null),
    -- Promedio de los meses cerrados con datos (hasta tres): con un solo mes no se divide entre tres.
    'ingreso_promedio', round(coalesce((select total from t where tipo = 'ingreso'), 0)
       / greatest((select max(meses) from t), 1), 2)::text,
    'gasto_promedio', round(coalesce((select total from t where tipo = 'gasto'), 0)
       / greatest((select max(meses) from t), 1), 2)::text,
    'liquido', coalesce((select sum(valor_base) from s where tipo in ('efectivo', 'banco', 'ahorro')), 0)::text,
    'deuda_total', coalesce((select -sum(valor_base) from s where tipo in ('tarjeta', 'prestamo', 'otra_deuda') and valor_base < 0), 0)::text,
    'cuotas_mensuales', coalesce((select sum(cuota) from public.cuentas where espacio_id = p_espacio
       and tipo = 'prestamo' and archivada_en is null and cuota is not null), 0)::text,
    'credito_usado', coalesce((select -sum(s.valor_base) from s where tipo = 'tarjeta' and valor_base < 0), 0)::text,
    'credito_limite', coalesce((select sum(c.limite_credito) from public.cuentas c
       where c.espacio_id = p_espacio and c.tipo = 'tarjeta' and c.archivada_en is null), 0)::text,
    'fondo_emergencia', coalesce((select sum(public.apartado_meta(m.id)) from public.metas m
       where m.espacio_id = p_espacio and m.tipo = 'emergencia' and m.archivada_en is null), 0)::text,
    -- Lo que debes son solo las deudas (tarjetas, préstamos y otras deudas en contra), igual
    -- que la lista de deudas. Una cuenta para gastar en negativo resta de lo que tienes.
    'activos', coalesce((select sum(valor_base) from s
       where not (tipo in ('tarjeta', 'prestamo', 'otra_deuda') and valor_base < 0)), 0)::text,
    'pasivos', coalesce((select -sum(valor_base) from s
       where tipo in ('tarjeta', 'prestamo', 'otra_deuda') and valor_base < 0), 0)::text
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
      coalesce(sum(x.importe_base) filter (where m.tipo = 'ingreso'), 0) as ingresos,
      coalesce(sum(x.importe_base) filter (where m.tipo <> 'ingreso'), 0) as gastos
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
