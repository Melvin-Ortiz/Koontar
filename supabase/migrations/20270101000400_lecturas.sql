-- Koontar 2.0 · Lecturas. Una sola verdad del dinero: cada cifra que ve la persona sale
-- de estas funciones, y todas las pantallas leen de aquí.
--
-- Todas exigen membresía y son estables. Los importes viajan como texto decimal
-- (numeric → text) para que la app nunca los pase por float.

-- ------------------------------------------------------------------ fechas

-- Suma n periodos a una fecha. Quincenal alterna entre el 15 y el último día del mes
-- (o el 30), que es como se cobra en RD.
create or replace function public.sumar_periodo(p_fecha date, p_frecuencia text, p_n int default 1)
returns date
language plpgsql immutable as $$
declare
  d date := p_fecha;
  i int;
  fin date;
begin
  if p_n <= 0 then
    return p_fecha;
  end if;
  case p_frecuencia
    when 'semanal' then return p_fecha + 7 * p_n;
    when 'mensual' then return (p_fecha + make_interval(months => p_n))::date;
    when 'anual' then return (p_fecha + make_interval(years => p_n))::date;
    when 'quincenal' then
      for i in 1..p_n loop
        fin := (date_trunc('month', d) + interval '1 month - 1 day')::date;
        if extract(day from d) < 15 then
          d := date_trunc('month', d)::date + 14;
        elsif extract(day from d) < least(30, extract(day from fin)) then
          d := date_trunc('month', d)::date + (least(30, extract(day from fin))::int - 1);
        else
          d := (date_trunc('month', d) + interval '1 month')::date + 14;
        end if;
      end loop;
      return d;
    else
      raise exception 'frecuencia_invalida' using errcode = '22023';
  end case;
end;
$$;
grant execute on function public.sumar_periodo(date, text, int) to authenticated, service_role;

-- El próximo cobro a partir de hoy, según la configuración del espacio.
create or replace function public.proximo_cobro(p_espacio uuid) returns date
language plpgsql stable security definer set search_path = public as $$
declare
  e public.espacios;
  hoy date;
  d date;
  dia int;
  candidatos date[] := '{}';
  fin date;
  mes date;
begin
  select * into e from public.espacios where id = p_espacio;
  hoy := public.hoy_espacio(p_espacio);
  if e.frecuencia_cobro in ('semanal') and e.proximo_cobro is not null then
    d := e.proximo_cobro;
    while d < hoy loop
      d := d + 7;
    end loop;
    return d;
  end if;
  if e.frecuencia_cobro = 'irregular' then
    return case when e.proximo_cobro >= hoy then e.proximo_cobro end;
  end if;
  if coalesce(array_length(e.dias_cobro, 1), 0) = 0 then
    return case when e.proximo_cobro >= hoy then e.proximo_cobro end;
  end if;
  foreach mes in array array[date_trunc('month', hoy)::date, (date_trunc('month', hoy) + interval '1 month')::date] loop
    fin := (mes + interval '1 month - 1 day')::date;
    foreach dia in array e.dias_cobro loop
      d := mes + (least(dia, extract(day from fin)::int) - 1);
      if d >= hoy then
        candidatos := candidatos || d;
      end if;
    end loop;
  end loop;
  return (select min(x) from unnest(candidatos) x);
end;
$$;
revoke execute on function public.proximo_cobro(uuid) from public, anon;
grant execute on function public.proximo_cobro(uuid) to authenticated, service_role;

-- ------------------------------------------------------------------ saldos

-- Saldo de cada cuenta en su moneda y en moneda base (a la tasa de hoy), y su valor
-- (última valoración si existe; si no, el saldo).
create or replace function public.saldos(p_espacio uuid, p_hasta date default null)
returns table (
  cuenta_id uuid, tipo text, moneda text, disponible boolean, archivada boolean,
  saldo numeric, valor numeric, valor_base numeric, tasa numeric
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_hasta date;
begin
  perform public.exigir_miembro(p_espacio);
  v_hasta := coalesce(p_hasta, public.hoy_espacio(p_espacio) + 366);
  return query
  with libro as (
    select pa.cuenta_id, sum(pa.importe) as saldo
    from public.partidas pa
    join public.movimientos m on m.id = pa.movimiento_id
    where pa.espacio_id = p_espacio and m.estado = 'confirmado' and m.borrado_en is null
      and m.fecha <= v_hasta
    group by pa.cuenta_id
  ),
  val as (
    select distinct on (v.cuenta_id) v.cuenta_id, v.valor
    from public.valoraciones v
    where v.espacio_id = p_espacio and v.fecha <= v_hasta
    order by v.cuenta_id, v.fecha desc
  )
  select c.id, c.tipo, c.moneda, c.disponible, c.archivada_en is not null,
    coalesce(l.saldo, 0)::numeric,
    coalesce(val.valor * case when public.es_pasivo(c.tipo) then -1 else 1 end, l.saldo, 0)::numeric,
    round(coalesce(val.valor * case when public.es_pasivo(c.tipo) then -1 else 1 end, l.saldo, 0)
      * x.tasa, 2)::numeric,
    x.tasa
  from public.cuentas c
  left join libro l on l.cuenta_id = c.id
  left join val on val.cuenta_id = c.id
  cross join lateral (
    select case
      when c.moneda = (select moneda_base from public.espacios where id = p_espacio) then 1::numeric
      else (select t.tasa from public.tasas_cambio t
            where t.espacio_id = p_espacio and t.moneda = c.moneda
            order by (t.fecha <= v_hasta) desc, t.fecha desc limit 1)
    end as tasa
  ) x
  where c.espacio_id = p_espacio;
end;
$$;
revoke execute on function public.saldos(uuid, date) from public, anon;
grant execute on function public.saldos(uuid, date) to authenticated, service_role;

-- Lo apartado en metas que sale del disponible (metas sin cuenta o en una cuenta disponible).
create or replace function public._apartado_disponible(p_espacio uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(a.monto), 0)
  from public.meta_aportes a
  join public.metas m on m.id = a.meta_id
  left join public.cuentas c on c.id = m.cuenta_id
  where a.espacio_id = p_espacio and m.archivada_en is null
    and (m.cuenta_id is null or c.disponible);
$$;
revoke execute on function public._apartado_disponible(uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ resumen

-- El resumen de un periodo. Lo leen Inicio, Movimientos, Presupuesto, Cierre y Análisis.
create or replace function public.resumen_periodo(p_espacio uuid, p_desde date, p_hasta date)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  r jsonb;
begin
  perform public.exigir_miembro(p_espacio);
  with mc as (
    select c.tipo as ctipo, c.id as categoria_id, c.padre_id, c.grupo, sum(x.importe_base) as total,
      count(distinct m.id) as cantidad
    from public.movimiento_categorias x
    join public.movimientos m on m.id = x.movimiento_id
    join public.categorias c on c.id = x.categoria_id
    where x.espacio_id = p_espacio and m.estado = 'confirmado' and m.borrado_en is null
      and m.fecha between p_desde and p_hasta
      and m.tipo in ('gasto', 'ingreso', 'pago_deuda')
    group by c.tipo, c.id, c.padre_id, c.grupo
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
revoke execute on function public.resumen_periodo(uuid, date, date) from public, anon;
grant execute on function public.resumen_periodo(uuid, date, date) to authenticated, service_role;

-- Totales por mes de los últimos n meses (gráfico de Análisis y tendencia).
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
    select date_trunc('month', m.fecha)::date as mes, c.tipo, sum(x.importe_base) as total
    from public.movimiento_categorias x
    join public.movimientos m on m.id = x.movimiento_id
    join public.categorias c on c.id = x.categoria_id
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
revoke execute on function public.serie_mensual(uuid, int) from public, anon;
grant execute on function public.serie_mensual(uuid, int) to authenticated, service_role;

-- ------------------------------------------------------------------ tarjetas

-- Fecha de un día del mes (recortado al último día si el mes es más corto).
create or replace function public._dia_del_mes(p_mes date, p_dia int) returns date
language sql immutable as $$
  select date_trunc('month', p_mes)::date
    + (least(p_dia, extract(day from (date_trunc('month', p_mes) + interval '1 month - 1 day'))::int) - 1);
$$;

create or replace function public.estado_tarjeta(p_cuenta uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  c public.cuentas;
  hoy date;
  ult_corte date;
  prox_corte date;
  limite_pago date;
  saldo_actual numeric;
  saldo_corte numeric;
  pagos_desde_corte numeric;
  pago_total numeric;
  minimo numeric;
begin
  select * into c from public.cuentas where id = p_cuenta;
  if c.id is null or c.tipo <> 'tarjeta' then
    raise exception 'cuenta_invalida' using errcode = '22023';
  end if;
  perform public.exigir_miembro(c.espacio_id);
  hoy := public.hoy_espacio(c.espacio_id);
  saldo_actual := public.saldo_cuenta(p_cuenta);
  if c.dia_corte is null then
    return jsonb_build_object('saldo', saldo_actual::text, 'deuda', greatest(-saldo_actual, 0)::text,
      'limite', c.limite_credito::text, 'configurada', false);
  end if;
  ult_corte := public._dia_del_mes(hoy, c.dia_corte);
  if ult_corte > hoy then
    ult_corte := public._dia_del_mes((hoy - interval '1 month')::date, c.dia_corte);
  end if;
  prox_corte := public._dia_del_mes((ult_corte + interval '1 month')::date, c.dia_corte);
  if c.dia_pago is not null then
    limite_pago := public._dia_del_mes(ult_corte, c.dia_pago);
    if limite_pago <= ult_corte then
      limite_pago := public._dia_del_mes((ult_corte + interval '1 month')::date, c.dia_pago);
    end if;
  end if;
  select coalesce(sum(pa.importe), 0) into saldo_corte
  from public.partidas pa join public.movimientos m on m.id = pa.movimiento_id
  where pa.cuenta_id = p_cuenta and m.estado = 'confirmado' and m.borrado_en is null
    and m.fecha <= ult_corte;
  select coalesce(sum(pa.importe), 0) into pagos_desde_corte
  from public.partidas pa join public.movimientos m on m.id = pa.movimiento_id
  where pa.cuenta_id = p_cuenta and m.estado = 'confirmado' and m.borrado_en is null
    and m.fecha > ult_corte and pa.importe > 0;
  -- Pago para no generar intereses: la deuda al corte menos lo ya pagado desde entonces.
  pago_total := greatest(-saldo_corte - pagos_desde_corte, 0);
  minimo := least(pago_total, round(greatest(-saldo_corte, 0) * coalesce(c.pago_minimo_pct, 5) / 100, 2));
  return jsonb_build_object(
    'configurada', true,
    'saldo', saldo_actual::text,
    'deuda', greatest(-saldo_actual, 0)::text,
    'limite', c.limite_credito::text,
    'disponible', case when c.limite_credito is not null
      then greatest(c.limite_credito + saldo_actual, 0)::text end,
    'ultimo_corte', ult_corte,
    'proximo_corte', prox_corte,
    'fecha_limite', limite_pago,
    'deuda_al_corte', greatest(-saldo_corte, 0)::text,
    'pago_sin_intereses', pago_total::text,
    'pago_minimo', minimo::text,
    'tasa_anual', c.tasa_anual::text
  );
end;
$$;
revoke execute on function public.estado_tarjeta(uuid) from public, anon;
grant execute on function public.estado_tarjeta(uuid) to authenticated, service_role;

-- ------------------------------------------------------------------ eventos

-- Lo que viene entre dos fechas: cobros, recurrentes, cortes y pagos de tarjeta, cuotas
-- de préstamo, cuotas y turno de SAN, metas y vencimientos de certificados.
-- monto: con signo, en la moneda indicada (positivo entra, negativo sale).
create or replace function public.eventos(p_espacio uuid, p_desde date, p_hasta date)
returns table (fecha date, tipo text, titulo text, monto numeric, moneda text, ref_id uuid)
language plpgsql stable security definer set search_path = public as $$
declare
  e public.espacios;
  r record;
  d date;
  n int;
  t jsonb;
begin
  perform public.exigir_miembro(p_espacio);
  select * into e from public.espacios where id = p_espacio;

  -- Cobros
  d := public.proximo_cobro(p_espacio);
  n := 0;
  while d is not null and d <= p_hasta and n < 60 loop
    if d >= p_desde then
      fecha := d; tipo := 'cobro'; titulo := 'Cobro'; monto := null; moneda := e.moneda_base; ref_id := null;
      return next;
    end if;
    n := n + 1;
    if e.frecuencia_cobro = 'semanal' then
      d := d + 7;
    elsif e.frecuencia_cobro = 'irregular' then
      d := null;
    else
      d := (select min(x) from (
        select public._dia_del_mes(mes, dia) as x
        from unnest(e.dias_cobro) dia,
          unnest(array[date_trunc('month', d)::date, (date_trunc('month', d) + interval '1 month')::date]) mes
      ) s where x > d);
    end if;
  end loop;

  -- Recurrentes
  for r in
    select rc.*, c.moneda as cmoneda from public.recurrentes rc
    join public.cuentas c on c.id = rc.cuenta_id
    where rc.espacio_id = p_espacio and rc.activo
  loop
    d := r.proxima_fecha;
    n := 0;
    while d <= p_hasta and (r.hasta is null or d <= r.hasta) and n < 400 loop
      if d >= p_desde then
        fecha := d;
        tipo := 'recurrente';
        titulo := r.descripcion;
        monto := case when r.tipo = 'ingreso' then r.monto else -r.monto end;
        moneda := r.cmoneda;
        ref_id := r.id;
        return next;
      end if;
      n := n + 1;
      d := public.sumar_periodo(r.proxima_fecha, r.frecuencia, n);
    end loop;
  end loop;

  -- Tarjetas: corte y fecha límite
  for r in
    select c.* from public.cuentas c
    where c.espacio_id = p_espacio and c.tipo = 'tarjeta' and c.archivada_en is null and c.dia_corte is not null
  loop
    t := public.estado_tarjeta(r.id);
    if (t ->> 'proximo_corte')::date between p_desde and p_hasta then
      fecha := (t ->> 'proximo_corte')::date; tipo := 'corte_tarjeta'; titulo := 'Corte de ' || r.nombre;
      monto := null; moneda := r.moneda; ref_id := r.id;
      return next;
    end if;
    if (t ->> 'fecha_limite')::date between p_desde and p_hasta and (t ->> 'pago_sin_intereses')::numeric > 0 then
      fecha := (t ->> 'fecha_limite')::date; tipo := 'pago_tarjeta'; titulo := 'Pagar ' || r.nombre;
      monto := -(t ->> 'pago_sin_intereses')::numeric; moneda := r.moneda; ref_id := r.id;
      return next;
    end if;
  end loop;

  -- Préstamos con cuota: el día de inicio de cada mes, mientras quede deuda.
  for r in
    select c.* from public.cuentas c
    where c.espacio_id = p_espacio and c.tipo = 'prestamo' and c.archivada_en is null
      and c.cuota is not null and c.fecha_inicio is not null
  loop
    if public.saldo_cuenta(r.id) < 0 then
      n := 0;
      d := r.fecha_inicio;
      while d <= p_hasta and n < 600 loop
        if d >= p_desde then
          fecha := d; tipo := 'cuota_prestamo'; titulo := 'Cuota de ' || r.nombre;
          monto := -r.cuota; moneda := r.moneda; ref_id := r.id;
          return next;
        end if;
        n := n + 1;
        d := (r.fecha_inicio + make_interval(months => n))::date;
      end loop;
    end if;
  end loop;

  -- SAN: mis cuotas pendientes y mi turno.
  for r in
    select s.* from public.sanes s
    where s.espacio_id = p_espacio and s.terminado_en is null and s.mi_turno is not null
  loop
    for n in 1..r.participantes loop
      d := public.sumar_periodo(r.fecha_inicio, r.frecuencia, n - 1);
      exit when d > p_hasta;
      if d >= p_desde and not exists (
        select 1 from public.san_pagos sp where sp.san_id = r.id and sp.ronda = n and sp.turno = r.mi_turno
      ) then
        fecha := d; tipo := 'cuota_san'; titulo := 'Cuota de SAN ' || r.nombre;
        monto := -r.cuota; moneda := e.moneda_base; ref_id := r.id;
        return next;
      end if;
      if n = r.mi_turno and d >= p_desde and r.recibido_en is null then
        fecha := d; tipo := 'turno_san'; titulo := 'Te toca el SAN ' || r.nombre;
        monto := r.cuota * r.participantes; moneda := e.moneda_base; ref_id := r.id;
        return next;
      end if;
    end loop;
  end loop;

  -- Metas con fecha y certificados que vencen.
  for r in
    select m.* from public.metas m
    where m.espacio_id = p_espacio and m.archivada_en is null and m.completada_en is null
      and m.fecha_objetivo between p_desde and p_hasta
  loop
    fecha := r.fecha_objetivo; tipo := 'meta'; titulo := r.nombre; monto := null;
    moneda := e.moneda_base; ref_id := r.id;
    return next;
  end loop;
  for r in
    select c.* from public.cuentas c
    where c.espacio_id = p_espacio and c.tipo = 'certificado' and c.archivada_en is null
      and c.fecha_vencimiento between p_desde and p_hasta
  loop
    fecha := r.fecha_vencimiento; tipo := 'vence_certificado'; titulo := 'Vence ' || r.nombre;
    monto := null; moneda := r.moneda; ref_id := r.id;
    return next;
  end loop;
end;
$$;
revoke execute on function public.eventos(uuid, date, date) from public, anon;
grant execute on function public.eventos(uuid, date, date) to authenticated, service_role;

-- ------------------------------------------------------------------ inicio

-- Como tasa_vigente, pero sin tasa devuelve null en vez de error (para sumas de lectura).
create or replace function public._tasa_segura(p_espacio uuid, p_moneda text, p_fecha date)
returns numeric
language plpgsql stable security definer set search_path = public as $$
begin
  return public.tasa_vigente(p_espacio, p_moneda, p_fecha);
exception when others then
  return null;
end;
$$;
revoke execute on function public._tasa_segura(uuid, text, date) from public, anon, authenticated;

-- Todo lo que muestra Inicio, en una llamada.
create or replace function public.inicio(p_espacio uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  e public.espacios;
  hoy date;
  cobro date;
  disp numeric;
  apartado numeric;
  comprometido numeric;
  dias int;
  r jsonb;
begin
  perform public.exigir_miembro(p_espacio);
  select * into e from public.espacios where id = p_espacio;
  hoy := public.hoy_espacio(p_espacio);
  cobro := public.proximo_cobro(p_espacio);

  select coalesce(sum(valor_base), 0) into disp
  from public.saldos(p_espacio) s where s.disponible and not s.archivada;
  apartado := public._apartado_disponible(p_espacio);
  -- Lo que ya está comprometido antes del cobro (recurrentes, cuotas, pagos de tarjeta, SAN).
  select coalesce(-sum(ev.monto * public._tasa_segura(p_espacio, ev.moneda, ev.fecha)), 0)
    into comprometido
  from public.eventos(p_espacio, hoy, coalesce(cobro - 1, hoy + 30)) ev
  where ev.monto < 0;

  dias := case when cobro is null then null else greatest(cobro - hoy, 1) end;

  select jsonb_build_object(
    'hoy', hoy,
    'moneda', e.moneda_base,
    'saldo_disponible', disp::text,
    'apartado_metas', apartado::text,
    'comprometido', comprometido::text,
    'disponible', (disp - apartado - comprometido)::text,
    'proximo_cobro', cobro,
    'dias_hasta_cobro', dias,
    'por_dia', case when dias is null then null
      else round(greatest(disp - apartado - comprometido, 0) / dias, 2)::text end,
    'mes', public.resumen_periodo(p_espacio, date_trunc('month', hoy)::date, hoy),
    'proximos', coalesce((select jsonb_agg(jsonb_build_object(
        'fecha', ev.fecha, 'tipo', ev.tipo, 'titulo', ev.titulo, 'monto', ev.monto::text,
        'moneda', ev.moneda, 'ref_id', ev.ref_id) order by ev.fecha, ev.tipo)
      from public.eventos(p_espacio, hoy, hoy + 6) ev), '[]'::jsonb),
    'metas', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'nombre', m.nombre, 'objetivo', m.objetivo::text, 'icono', m.icono,
        'apartado', public.apartado_meta(m.id)::text, 'fecha_objetivo', m.fecha_objetivo)
        order by m.destacada desc, m.orden, m.creado_en)
      from (select * from public.metas where espacio_id = p_espacio and archivada_en is null
            and completada_en is null order by destacada desc, orden, creado_en limit 3) m), '[]'::jsonb),
    'por_confirmar', (select count(*) from public.movimientos m
      where m.espacio_id = p_espacio and m.estado = 'por_confirmar' and m.borrado_en is null),
    'tiene_movimientos', exists (select 1 from public.movimientos m
      where m.espacio_id = p_espacio and m.tipo <> 'apertura' and m.borrado_en is null)
  ) into r;
  return r;
end;
$$;
revoke execute on function public.inicio(uuid) from public, anon;
grant execute on function public.inicio(uuid) to authenticated, service_role;

-- ------------------------------------------------------------------ movimientos

-- Lista paginada con filtros en el servidor. Cursor por (fecha, creado_en, id).
-- p: id (uno solo, también en papelera), texto, tipos [..], cuenta_id, categoria_id, etiqueta_id, desde, hasta,
--    por_confirmar (bool), papelera (bool), cursor {fecha, creado_en, id}, limite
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

-- ------------------------------------------------------------------ presupuesto

-- El presupuesto de un mes por categoría: planificado, arrastre, gastado y disponible.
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
revoke execute on function public.presupuesto_mes(uuid, date) from public, anon;
grant execute on function public.presupuesto_mes(uuid, date) to authenticated;

-- ------------------------------------------------------------------ patrimonio

-- Activos, pasivos y patrimonio al final de cada uno de los últimos n meses.
create or replace function public.patrimonio_historial(p_espacio uuid, p_meses int default 12)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  hoy date;
  r jsonb;
  mes date;
  fin date;
  act numeric;
  pas numeric;
  serie jsonb := '[]'::jsonb;
  g int;
begin
  perform public.exigir_miembro(p_espacio);
  hoy := public.hoy_espacio(p_espacio);
  for g in reverse least(greatest(p_meses, 1), 36) - 1 .. 0 loop
    mes := (date_trunc('month', hoy) - make_interval(months => g))::date;
    fin := least((mes + interval '1 month - 1 day')::date, hoy);
    select coalesce(sum(valor_base) filter (where valor_base > 0), 0),
           coalesce(-sum(valor_base) filter (where valor_base < 0), 0)
      into act, pas
    from public.saldos(p_espacio, fin);
    serie := serie || jsonb_build_object('mes', mes, 'activos', act::text, 'pasivos', pas::text,
      'patrimonio', (act - pas)::text);
  end loop;
  return serie;
end;
$$;
revoke execute on function public.patrimonio_historial(uuid, int) from public, anon;
grant execute on function public.patrimonio_historial(uuid, int) to authenticated;

-- ------------------------------------------------------------------ indicadores

-- Las entradas del score de salud (la fórmula vive en packages/core/salud.ts con pruebas).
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
    select c.tipo, sum(x.importe_base) as total, count(distinct date_trunc('month', m.fecha)) as meses
    from public.movimiento_categorias x
    join public.movimientos m on m.id = x.movimiento_id
    join public.categorias c on c.id = x.categoria_id
    where x.espacio_id = p_espacio and m.estado = 'confirmado' and m.borrado_en is null
      and m.fecha >= ini3 and m.fecha < date_trunc('month', hoy)
      and m.tipo in ('gasto', 'ingreso', 'pago_deuda')
    group by c.tipo
  ),
  s as (select * from public.saldos(p_espacio) where not archivada)
  select jsonb_build_object(
    'meses_con_datos', (select count(distinct date_trunc('month', fecha)) from public.movimientos
       where espacio_id = p_espacio and tipo <> 'apertura' and borrado_en is null),
    'ingreso_promedio', round(coalesce((select total from t where tipo = 'ingreso'), 0) / 3, 2)::text,
    'gasto_promedio', round(coalesce((select total from t where tipo = 'gasto'), 0) / 3, 2)::text,
    'liquido', coalesce((select sum(valor_base) from s where tipo in ('efectivo', 'banco', 'ahorro')), 0)::text,
    'deuda_total', coalesce((select -sum(valor_base) from s where tipo in ('tarjeta', 'prestamo', 'otra_deuda') and valor_base < 0), 0)::text,
    'cuotas_mensuales', coalesce((select sum(cuota) from public.cuentas where espacio_id = p_espacio
       and tipo = 'prestamo' and archivada_en is null and cuota is not null), 0)::text,
    'credito_usado', coalesce((select -sum(s.valor_base) from s where tipo = 'tarjeta' and valor_base < 0), 0)::text,
    'credito_limite', coalesce((select sum(c.limite_credito) from public.cuentas c
       where c.espacio_id = p_espacio and c.tipo = 'tarjeta' and c.archivada_en is null), 0)::text,
    'fondo_emergencia', coalesce((select sum(public.apartado_meta(m.id)) from public.metas m
       where m.espacio_id = p_espacio and m.tipo = 'emergencia' and m.archivada_en is null), 0)::text,
    'activos', coalesce((select sum(valor_base) from s where valor_base > 0), 0)::text,
    'pasivos', coalesce((select -sum(valor_base) from s where valor_base < 0), 0)::text
  ) into r;
  return r;
end;
$$;
revoke execute on function public.indicadores(uuid) from public, anon;
grant execute on function public.indicadores(uuid) to authenticated;

-- ------------------------------------------------------------------ cierre

create or replace function public.cerrar_mes(p_espacio uuid, p_periodo date, p_reflexion jsonb default '{}')
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.exigir_miembro(p_espacio);
  v_ini date := date_trunc('month', p_periodo)::date;
  v_fin date := (date_trunc('month', p_periodo) + interval '1 month - 1 day')::date;
begin
  if v_fin >= public.hoy_espacio(p_espacio) then
    raise exception 'mes_no_terminado' using errcode = '22023';
  end if;
  insert into public.cierres (espacio_id, periodo, cerrado_por, reflexion, resumen)
  values (p_espacio, v_ini, v_uid, coalesce(p_reflexion, '{}'),
    public.resumen_periodo(p_espacio, v_ini, v_fin))
  on conflict (espacio_id, periodo) do update set reflexion = excluded.reflexion;
  perform public._anotar(p_espacio, 'cerrar', 'periodo', null, jsonb_build_object('periodo', v_ini));
end;
$$;
revoke execute on function public.cerrar_mes(uuid, date, jsonb) from public, anon;
grant execute on function public.cerrar_mes(uuid, date, jsonb) to authenticated;

create or replace function public.reabrir_mes(p_espacio uuid, p_periodo date) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_miembro(p_espacio);
  delete from public.cierres where espacio_id = p_espacio and periodo = date_trunc('month', p_periodo)::date;
  perform public._anotar(p_espacio, 'reabrir', 'periodo', null,
    jsonb_build_object('periodo', date_trunc('month', p_periodo)::date));
end;
$$;
revoke execute on function public.reabrir_mes(uuid, date) from public, anon;
grant execute on function public.reabrir_mes(uuid, date) to authenticated;
