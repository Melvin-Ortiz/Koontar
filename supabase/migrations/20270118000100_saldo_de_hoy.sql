-- El saldo de hoy se separa de lo programado, y las cifras de la salud dejan de mezclar monedas.
--
-- Antes, un movimiento confirmado con fecha futura (hasta 366 días) ya bajaba el saldo de hoy.
-- Ahora el saldo llega hasta hoy; lo que tiene fecha después se ve aparte, como "programado",
-- y lo que sale antes del próximo cobro queda comprometido en Inicio.

-- Saldo de cada cuenta hasta hoy (o hasta p_hasta), su valor, y lo que ya tiene fecha después.
drop function public.saldos(uuid, date);
CREATE OR REPLACE FUNCTION public.saldos(p_espacio uuid, p_hasta date DEFAULT NULL::date)
 RETURNS TABLE(cuenta_id uuid, tipo text, moneda text, disponible boolean, archivada boolean, saldo numeric, valor numeric, valor_base numeric, tasa numeric, programado numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_hasta date;
begin
  perform public.exigir_miembro(p_espacio);
  v_hasta := coalesce(p_hasta, public.hoy_espacio(p_espacio));
  return query
  with libro as (
    select pa.cuenta_id,
      sum(pa.importe) filter (where m.fecha <= v_hasta) as saldo,
      sum(pa.importe) filter (where m.fecha > v_hasta) as programado
    from public.partidas pa
    join public.movimientos m on m.id = pa.movimiento_id
    where pa.espacio_id = p_espacio and m.estado = 'confirmado' and m.borrado_en is null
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
    x.tasa,
    coalesce(l.programado, 0)::numeric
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
$function$;
revoke execute on function public.saldos(uuid, date) from public, anon;
grant execute on function public.saldos(uuid, date) to authenticated, service_role;

create or replace function public.saldo_cuenta(p_cuenta uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(pa.importe), 0)
  from public.partidas pa
  join public.movimientos m on m.id = pa.movimiento_id
  where pa.cuenta_id = p_cuenta and m.estado = 'confirmado' and m.borrado_en is null
    and m.fecha <= public.hoy_espacio(pa.espacio_id);
$$;
revoke execute on function public.saldo_cuenta(uuid) from public, anon, authenticated;

-- Con lo programado incluido: para archivar una cuenta sin dejarle nada pendiente.
create or replace function public._saldo_final(p_cuenta uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(pa.importe), 0)
  from public.partidas pa
  join public.movimientos m on m.id = pa.movimiento_id
  where pa.cuenta_id = p_cuenta and m.estado = 'confirmado' and m.borrado_en is null;
$$;
revoke execute on function public._saldo_final(uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.archivar_cuenta(p_cuenta uuid, p_destino uuid DEFAULT NULL::uuid, p_ajustar boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  c public.cuentas;
  v_saldo numeric;
  v_hoy date;
  v_mov uuid;
begin
  select * into c from public.cuentas where id = p_cuenta;
  if c.id is null then
    raise exception 'cuenta_invalida' using errcode = '22023';
  end if;
  perform public.exigir_miembro(c.espacio_id);
  if c.archivada_en is not null then
    return;
  end if;
  v_saldo := public._saldo_final(p_cuenta);
  v_hoy := public.hoy_espacio(c.espacio_id);
  if v_saldo <> 0 then
    if p_destino is not null then
      perform public.registrar_movimiento(jsonb_build_object(
        'espacio_id', c.espacio_id,
        'tipo', 'transferencia',
        'fecha', v_hoy,
        'descripcion', 'Saldo de ' || c.nombre,
        'cuenta_id', case when v_saldo > 0 then p_cuenta else p_destino end,
        'cuenta_destino_id', case when v_saldo > 0 then p_destino else p_cuenta end,
        'monto', abs(v_saldo)::text
      ));
    elsif p_ajustar then
      perform public.registrar_movimiento(jsonb_build_object(
        'espacio_id', c.espacio_id,
        'tipo', 'ajuste',
        'fecha', v_hoy,
        'descripcion', 'Cierre de ' || c.nombre,
        'cuenta_id', p_cuenta,
        'monto', (-v_saldo)::text
      ));
    else
      raise exception 'cuenta_con_saldo' using errcode = '22023';
    end if;
  end if;
  -- Lo que se paga solo desde esta cuenta pasa a la que recibe el saldo; si no hay, se apaga. Antes
  -- seguía encendido y fallaba cada día sin que nadie lo supiera.
  update public.recurrentes set cuenta_id = p_destino
  where cuenta_id = p_cuenta and p_destino is not null and cuenta_destino_id is distinct from p_destino;
  update public.recurrentes set activo = false where p_cuenta in (cuenta_id, cuenta_destino_id);
  update public.metas set cuenta_id = p_destino where cuenta_id = p_cuenta;
  update public.favoritos set cuenta_id = p_destino where cuenta_id = p_cuenta;
  update public.cuentas set archivada_en = now(), principal = false where id = p_cuenta;
  perform public._anotar(c.espacio_id, 'archivar', 'cuenta', p_cuenta);
end;
$function$;

CREATE OR REPLACE FUNCTION public.estado_tarjeta(p_cuenta uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  c public.cuentas;
  hoy date;
  ult_corte date;
  prox_corte date;
  limite_pago date;
  saldo_actual numeric;
  saldo_corte numeric;
  pagos_desde_corte numeric;
  pagos_programados numeric;
  pago_total numeric;
  minimo numeric;
  hay_antes boolean;
  b public.cortes_tarjeta;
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
  -- El corte que vino en el estado del banco manda sobre el calculado. Se acepta aunque el
  -- banco lo haya movido unos días (un fin de semana, un feriado).
  select * into b from public.cortes_tarjeta x
  where x.cuenta_id = p_cuenta and x.corte between ult_corte - 6 and hoy
  order by x.corte desc limit 1;
  if b.cuenta_id is not null then
    ult_corte := b.corte;
  end if;
  prox_corte := public._dia_del_mes((date_trunc('month', ult_corte) + interval '1 month')::date, c.dia_corte);
  if prox_corte < ult_corte + 15 then
    -- El corte del día 1 que el banco adelantó al 31: el próximo es un mes después.
    prox_corte := public._dia_del_mes((date_trunc('month', prox_corte) + interval '1 month')::date, c.dia_corte);
  end if;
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
    and m.fecha > ult_corte and m.fecha <= hoy and pa.importe > 0
    -- La devolución de una compra baja lo que debes, pero el banco te sigue cobrando ese corte.
    and m.tipo <> 'ingreso';
  -- Un pago con fecha futura no la da por pagada hoy, pero ya está previsto.
  select coalesce(sum(pa.importe), 0) into pagos_programados
  from public.partidas pa join public.movimientos m on m.id = pa.movimiento_id
  where pa.cuenta_id = p_cuenta and m.estado = 'confirmado' and m.borrado_en is null
    and m.fecha > hoy and pa.importe > 0 and m.tipo <> 'ingreso';
  select exists (
    select 1 from public.partidas pa join public.movimientos m on m.id = pa.movimiento_id
    where pa.cuenta_id = p_cuenta and m.estado = 'confirmado' and m.borrado_en is null
      and m.fecha <= ult_corte
  ) into hay_antes;
  if b.cuenta_id is not null then
    limite_pago := coalesce(b.fecha_limite, limite_pago);
    saldo_corte := coalesce(-b.deuda, saldo_corte);
  end if;
  -- Pago para no generar intereses: la deuda al corte menos lo ya pagado desde entonces.
  pago_total := greatest(-saldo_corte - pagos_desde_corte, 0);
  minimo := least(pago_total, round(greatest(-saldo_corte, 0) * coalesce(c.pago_minimo_pct, 5) / 100, 2));
  if b.pago_minimo is not null then
    minimo := least(pago_total, greatest(b.pago_minimo - pagos_desde_corte, 0));
  end if;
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
    'pago_programado', pagos_programados::text,
    'tasa_anual', c.tasa_anual::text,
    -- La tarjeta se agregó después del último corte: Koontar todavía no sabe cuánto quedó
    -- al corte, así que no puede decir cuánto pagar ni dar por pagado ese corte.
    'sin_corte', b.cuenta_id is null and not hay_antes and saldo_actual < 0,
    -- Las cifras salen del estado del banco y no de una cuenta de Koontar.
    'del_banco', b.cuenta_id is not null
  );
end;
$function$;

-- Lo que viene, ahora también con lo programado y lo que está por confirmar.
CREATE OR REPLACE FUNCTION public.eventos(p_espacio uuid, p_desde date, p_hasta date)
 RETURNS TABLE(fecha date, tipo text, titulo text, monto numeric, moneda text, ref_id uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  e public.espacios;
  r record;
  d date;
  n int;
  t jsonb;
  v_falta numeric;
  v_hoy date;
begin
  perform public.exigir_miembro(p_espacio);
  select * into e from public.espacios where id = p_espacio;
  v_hoy := public.hoy_espacio(p_espacio);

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
      d := public._en_su_dia(public.sumar_periodo(r.proxima_fecha, r.frecuencia, n), r.frecuencia, r.dia);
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
    -- Lo que ya tiene un pago con fecha sale como programado: no se cuenta dos veces.
    v_falta := (t ->> 'pago_sin_intereses')::numeric - (t ->> 'pago_programado')::numeric;
    if (t ->> 'fecha_limite')::date between p_desde and p_hasta and v_falta > 0 then
      fecha := (t ->> 'fecha_limite')::date; tipo := 'pago_tarjeta'; titulo := 'Pagar ' || r.nombre;
      monto := -v_falta; moneda := r.moneda; ref_id := r.id;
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
        -- Pagada hasta quince días antes de su fecha, ya no se espera.
        if d >= p_desde and coalesce((
          select sum(-pa.importe_base) from public.movimientos m
          join public.partidas pa on pa.movimiento_id = m.id and pa.importe < 0
          where m.espacio_id = p_espacio and m.tipo in ('pago_deuda', 'transferencia')
            and m.estado = 'confirmado' and m.borrado_en is null
            and m.fecha > d - 15 and m.fecha <= d
            and exists (select 1 from public.partidas pd where pd.movimiento_id = m.id
              and pd.cuenta_id = r.id and pd.importe > 0)
        ), 0) < r.cuota * coalesce(public._tasa_segura(p_espacio, r.moneda, d), 1) * 0.95 then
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
        fecha := d; tipo := 'cuota_san'; titulo := 'Cuota · ' || public._nombre_san(r.nombre);
        monto := -r.cuota; moneda := e.moneda_base; ref_id := r.id;
        return next;
      end if;
      if n = r.mi_turno and d >= p_desde and r.recibido_en is null then
        fecha := d; tipo := 'turno_san'; titulo := 'Te toca ' || public._nombre_san(r.nombre);
        monto := r.cuota * r.participantes; moneda := e.moneda_base; ref_id := r.id;
        return next;
      end if;
    end loop;
  end loop;

  -- Lo confirmado con fecha futura y lo que espera que lo confirmen: lo que mueve en las
  -- cuentas para gastar. Un pase entre dos de ellas no cambia nada y no sale.
  for r in
    select m.id, m.estado, greatest(m.fecha, v_hoy) as dia,
      coalesce(nullif(m.descripcion, ''), nullif(m.comercio, ''), case m.tipo when 'gasto' then 'Gasto'
        when 'ingreso' then 'Ingreso' when 'pago_deuda' then 'Pago de deuda' else 'Movimiento' end) as que,
      sum(pa.importe_base) as total
    from public.movimientos m
    join public.partidas pa on pa.movimiento_id = m.id
    join public.cuentas c on c.id = pa.cuenta_id and c.disponible and c.archivada_en is null
    where m.espacio_id = p_espacio and m.borrado_en is null and m.tipo <> 'apertura'
      and ((m.estado = 'confirmado' and m.fecha > v_hoy) or m.estado = 'por_confirmar')
      and greatest(m.fecha, v_hoy) between p_desde and p_hasta
    group by m.id
    having sum(pa.importe_base) <> 0
  loop
    fecha := r.dia; tipo := case r.estado when 'confirmado' then 'programado' else 'por_confirmar' end;
    titulo := r.que; monto := r.total; moneda := e.moneda_base; ref_id := r.id;
    return next;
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
$function$;

CREATE OR REPLACE FUNCTION public.inicio(p_espacio uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  -- Lo que ya está comprometido antes del cobro (recurrentes, cuotas, pagos de tarjeta,
  -- SAN, lo programado y lo que está por confirmar).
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
      from public.eventos(p_espacio, hoy, hoy + 6) ev where ev.tipo <> 'por_confirmar'), '[]'::jsonb),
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
$function$;

CREATE OR REPLACE FUNCTION public.serie_mensual(p_espacio uuid, p_meses integer DEFAULT 12)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    select date_trunc('month', m.fecha)::date as mes, case when m.tipo = 'ingreso' and x.importe_base > 0 then 'ingreso' else 'gasto' end as tipo, sum(x.importe_base) as total
    from public.movimiento_categorias x
    join public.movimientos m on m.id = x.movimiento_id
    where x.espacio_id = p_espacio and m.estado = 'confirmado' and m.borrado_en is null
      and m.fecha >= (select min(mes) from meses) and m.fecha <= hoy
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
$function$;

CREATE OR REPLACE FUNCTION public.indicadores(p_espacio uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  hoy date;
  ini3 date;
  r jsonb;
begin
  perform public.exigir_miembro(p_espacio);
  hoy := public.hoy_espacio(p_espacio);
  ini3 := (date_trunc('month', hoy) - interval '3 months')::date;
  with t as (
    select case when m.tipo = 'ingreso' and x.importe_base > 0 then 'ingreso' else 'gasto' end as tipo, sum(x.importe_base) as total, count(distinct date_trunc('month', m.fecha)) as meses
    from public.movimiento_categorias x
    join public.movimientos m on m.id = x.movimiento_id
    where x.espacio_id = p_espacio and m.estado = 'confirmado' and m.borrado_en is null
      and m.fecha >= ini3 and m.fecha < date_trunc('month', hoy)
      and m.tipo in ('gasto', 'ingreso', 'pago_deuda')
    group by 1
  ),
  s as (
    select sa.*, c.limite_credito, c.pago_minimo_pct, c.cuota, c.redito_pct, coalesce(c.tarjeta_id, c.id) as plastico
    from public.saldos(p_espacio) sa join public.cuentas c on c.id = sa.cuenta_id
    where not sa.archivada
  ),
  -- Una tarjeta con su lado en dólares es un solo plástico. Sin límite puesto no se puede medir.
  plasticos as (
    select sum(limite_credito * tasa) as limite, greatest(-sum(least(valor_base, 0)), 0) as usado
    from s where tipo = 'tarjeta' group by plastico
  ),
  -- Lo que hay que pagar cada mes por lo que se debe, en la moneda principal.
  pagos as (
    select tipo, case
        when tipo = 'tarjeta' then -valor_base * coalesce(pago_minimo_pct, 5) / 100
        when cuota is not null then least(cuota * tasa, -valor_base)
        when redito_pct is not null then -valor_base * redito_pct / 100
      end as mes
    from s where tipo in ('tarjeta', 'prestamo', 'otra_deuda') and valor_base < 0
  )
  select jsonb_build_object(
    'meses_con_datos', (select count(distinct date_trunc('month', fecha)) from public.movimientos
       where espacio_id = p_espacio and tipo <> 'apertura' and borrado_en is null
         and estado = 'confirmado' and fecha <= hoy),
    'meses_cerrados', coalesce((select max(meses) from t), 0),
    -- Promedio de los meses cerrados con datos (hasta tres): con un solo mes no se divide entre tres.
    'ingreso_promedio', round(coalesce((select total from t where tipo = 'ingreso'), 0)
       / greatest((select max(meses) from t), 1), 2)::text,
    'gasto_promedio', round(coalesce((select total from t where tipo = 'gasto'), 0)
       / greatest((select max(meses) from t), 1), 2)::text,
    'liquido', coalesce((select sum(valor_base) from s where tipo in ('efectivo', 'banco', 'ahorro')), 0)::text,
    'deuda_total', coalesce((select -sum(valor_base) from s where tipo in ('tarjeta', 'prestamo', 'otra_deuda') and valor_base < 0), 0)::text,
    'cuotas_mensuales', coalesce((select round(sum(mes), 2) from pagos), 0)::text,
    'pagos_minimos', coalesce((select round(sum(mes), 2) from pagos where tipo = 'tarjeta'), 0)::text,
    'deudas_sin_cuota', (select count(*) from pagos where mes is null),
    'credito_usado', coalesce((select sum(usado) from plasticos where limite > 0), 0)::text,
    'credito_limite', coalesce((select round(sum(limite), 2) from plasticos where limite > 0), 0)::text,
    'fondo_emergencia', coalesce((select sum(public.apartado_meta(m.id)) from public.metas m
       where m.espacio_id = p_espacio and m.tipo = 'emergencia' and m.archivada_en is null), 0)::text,
    -- Del fondo, solo lo que está fuera del dinero líquido (en un certificado, por ejemplo): lo
    -- demás ya está contado en "liquido".
    'emergencia_fuera', coalesce((select sum(public.apartado_meta(m.id)) from public.metas m
       join public.cuentas c on c.id = m.cuenta_id
       where m.espacio_id = p_espacio and m.tipo = 'emergencia' and m.archivada_en is null
         and c.tipo not in ('efectivo', 'banco', 'ahorro')), 0)::text,
    -- Lo que debes son solo las deudas (tarjetas, préstamos y otras deudas en contra), igual
    -- que la lista de deudas. Una cuenta para gastar en negativo resta de lo que tienes.
    'activos', coalesce((select sum(valor_base) from s
       where not (tipo in ('tarjeta', 'prestamo', 'otra_deuda') and valor_base < 0)), 0)::text,
    'pasivos', coalesce((select -sum(valor_base) from s
       where tipo in ('tarjeta', 'prestamo', 'otra_deuda') and valor_base < 0), 0)::text
  ) into r;
  return r;
end;
$function$;

CREATE OR REPLACE FUNCTION public.presupuesto_mes(p_espacio uuid, p_periodo date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_ini date := date_trunc('month', p_periodo)::date;
  v_fin date := (date_trunc('month', p_periodo) + interval '1 month - 1 day')::date;
  r jsonb;
  res jsonb;
  v_hoy date;
begin
  perform public.exigir_miembro(p_espacio);
  v_hoy := public.hoy_espacio(p_espacio);
  -- Lo gastado llega hasta hoy; lo que falta del mes va aparte, como programado.
  res := public.resumen_periodo(p_espacio, v_ini, case when v_hoy between v_ini and v_fin then v_hoy else v_fin end);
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
    select x.categoria_id, date_trunc('month', m.fecha)::date as periodo,
      coalesce(sum(x.importe_base) filter (where m.fecha <= v_hoy), 0) as total,
      coalesce(sum(x.importe_base) filter (where m.fecha > v_hoy), 0) as programado
    from public.movimiento_categorias x
    join public.movimientos m on m.id = x.movimiento_id
    where x.espacio_id = p_espacio and m.estado = 'confirmado' and m.borrado_en is null
      and (m.tipo <> 'ingreso' or x.importe_base < 0)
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
      coalesce(g.total, 0) as gastado,
      coalesce(g.programado, 0) as programado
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
        'gastado', gastado::text, 'programado', programado::text,
        'disponible', (planificado + arrastre - gastado - programado)::text)
        order by grupo nulls last, gastado desc) from lineas), '[]'::jsonb)
  ) into r;
  return r;
end;
$function$;

-- Los programados de una cuenta que ya se archivó no podían entrar nunca.
update public.recurrentes r set activo = false
where r.activo and exists (select 1 from public.cuentas c
  where c.id in (r.cuenta_id, r.cuenta_destino_id) and c.archivada_en is not null);
