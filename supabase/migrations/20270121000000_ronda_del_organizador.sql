-- SAN con ronda del organizador: quien organiza se queda una ronda completa y todos pagan una
-- cuota más. Con 10 personas son 11 pagos, y cada turno sigue recibiendo 10 cuotas.
-- De paso: la cuota se puede pagar, y el SAN recibir, en una cuenta en otra moneda.

alter table public.sanes
  add column ronda_extra text check (ronda_extra in ('primera', 'ultima')),
  add column extra_movimiento_id uuid,
  add foreign key (espacio_id, extra_movimiento_id)
    references public.movimientos (espacio_id, id) on delete set null (extra_movimiento_id);
comment on column public.sanes.ronda_extra is
  'La ronda que se queda quien organiza: la primera, la última o ninguna (null).';
comment on column public.sanes.extra_movimiento_id is
  'Si organizo yo, el ingreso con que cobré mi ronda.';

-- Cuántas rondas tiene, cuál es la del organizador y en cuál me toca a mí.
create function public._rondas_san(s public.sanes) returns int
language sql immutable set search_path = public as $$
  select s.participantes + case when s.ronda_extra is null then 0 else 1 end;
$$;
create function public._ronda_extra_san(s public.sanes) returns int
language sql immutable set search_path = public as $$
  select case s.ronda_extra when 'primera' then 1 when 'ultima' then s.participantes + 1 end;
$$;
create function public._mi_ronda_san(s public.sanes) returns int
language sql immutable set search_path = public as $$
  select s.mi_turno + case when s.ronda_extra = 'primera' then 1 else 0 end;
$$;
-- Lo que cobro por organizar: la cuota de todos menos la mía.
create function public._monto_extra_san(s public.sanes) returns numeric
language sql immutable set search_path = public as $$
  select s.cuota * (s.participantes - case when s.mi_turno is null then 0 else 1 end);
$$;
create function public._extra_san_cobrada(s public.sanes) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.movimientos
    where id = s.extra_movimiento_id and espacio_id = s.espacio_id and borrado_en is null);
$$;
-- Un monto en la moneda principal, dicho en la de una cuenta.
create function public._monto_en_cuenta(p_cuenta uuid, p_monto numeric, p_fecha date) returns text
language sql stable security definer set search_path = public as $$
  select round(p_monto / public.tasa_vigente(c.espacio_id, c.moneda, p_fecha), 2)::text
  from public.cuentas c where c.id = p_cuenta;
$$;
revoke execute on function public._rondas_san(public.sanes), public._ronda_extra_san(public.sanes),
  public._mi_ronda_san(public.sanes), public._monto_extra_san(public.sanes),
  public._extra_san_cobrada(public.sanes), public._monto_en_cuenta(uuid, numeric, date)
  from public, anon, authenticated;

-- p: lo de antes y ronda_extra ('primera', 'ultima' o nada).
create or replace function public.crear_san(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_espacio uuid := (p ->> 'espacio_id')::uuid;
  v_cuenta uuid;
  v_id uuid;
  n text;
  i int := 0;
begin
  perform public.exigir_miembro(v_espacio);
  perform public._monto(p ->> 'cuota', 'cuota');
  v_cuenta := public.crear_cuenta(jsonb_build_object(
    'espacio_id', v_espacio, 'nombre', public._nombre_san(p ->> 'nombre'), 'tipo', 'san',
    'disponible', false
  ));
  insert into public.sanes (espacio_id, nombre, cuota, frecuencia, fecha_inicio, participantes,
    mi_turno, organizo, ronda_extra, cuenta_id)
  values (v_espacio, btrim(p ->> 'nombre'), (p ->> 'cuota')::numeric, p ->> 'frecuencia',
    (p ->> 'fecha_inicio')::date, (p ->> 'participantes')::smallint,
    nullif(p ->> 'mi_turno', '')::smallint, coalesce((p ->> 'organizo')::boolean, false),
    nullif(p ->> 'ronda_extra', ''), v_cuenta)
  returning id into v_id;
  if jsonb_typeof(p -> 'nombres') = 'array' then
    for n in select * from jsonb_array_elements_text(p -> 'nombres') loop
      i := i + 1;
      exit when i > (p ->> 'participantes')::int;
      if nullif(btrim(n), '') is not null then
        insert into public.san_participantes (espacio_id, san_id, turno, nombre)
        values (v_espacio, v_id, i, left(btrim(n), 40));
      end if;
    end loop;
  end if;
  return v_id;
end;
$$;

create or replace function public.pagar_cuota_san(p_san uuid, p_ronda smallint, p_cuenta uuid,
  p_fecha date default null, p_solicitud uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  s public.sanes;
  v_mov uuid;
  v_fecha date;
begin
  select * into s from public.sanes where id = p_san;
  if s.id is null then
    raise exception 'san_invalido' using errcode = '22023';
  end if;
  perform public.exigir_miembro(s.espacio_id);
  if s.mi_turno is null then
    raise exception 'san_sin_turno' using errcode = '22023';
  end if;
  if p_ronda < 1 or p_ronda > public._rondas_san(s)
    or (s.organizo and p_ronda = public._ronda_extra_san(s)) then
    raise exception 'ronda_invalida' using errcode = '22023';
  end if;
  if exists (select 1 from public.san_pagos where san_id = p_san and ronda = p_ronda and turno = s.mi_turno) then
    raise exception 'cuota_ya_pagada' using errcode = '22023';
  end if;
  v_fecha := coalesce(p_fecha, public.hoy_espacio(s.espacio_id));
  if p_ronda = public._ronda_extra_san(s) then
    -- Esta cuota se la queda quien organiza: no vuelve en mi turno, así que es un gasto.
    v_mov := public.registrar_movimiento(jsonb_build_object(
      'espacio_id', s.espacio_id, 'tipo', 'gasto', 'fecha', v_fecha,
      'descripcion', 'Cuota del organizador · ' || public._nombre_san(s.nombre),
      'cuenta_id', p_cuenta, 'categoria_id', public._categoria_sistema(s.espacio_id, 'intereses'),
      'monto', public._monto_en_cuenta(p_cuenta, s.cuota, v_fecha),
      'solicitud_id', coalesce(p_solicitud, gen_random_uuid())
    ));
  else
    v_mov := public.registrar_movimiento(jsonb_build_object(
      'espacio_id', s.espacio_id, 'tipo', 'transferencia', 'fecha', v_fecha,
      'descripcion', 'Cuota ' || p_ronda || ' · ' || public._nombre_san(s.nombre),
      'cuenta_id', p_cuenta, 'cuenta_destino_id', s.cuenta_id,
      'monto', public._monto_en_cuenta(p_cuenta, s.cuota, v_fecha), 'monto_destino', s.cuota::text,
      'solicitud_id', coalesce(p_solicitud, gen_random_uuid())
    ));
  end if;
  insert into public.san_pagos (espacio_id, san_id, ronda, turno, pagado_en, movimiento_id)
  values (s.espacio_id, p_san, p_ronda, s.mi_turno, v_fecha, v_mov);
  return v_mov;
end;
$$;

create or replace function public.recibir_san(p_san uuid, p_cuenta uuid, p_fecha date default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  s public.sanes;
  v_mov uuid;
  v_fecha date;
begin
  select * into s from public.sanes where id = p_san;
  if s.id is null then
    raise exception 'san_invalido' using errcode = '22023';
  end if;
  perform public.exigir_miembro(s.espacio_id);
  if s.recibido_en is not null then
    raise exception 'san_ya_recibido' using errcode = '22023';
  end if;
  v_fecha := coalesce(p_fecha, public.hoy_espacio(s.espacio_id));
  v_mov := public.registrar_movimiento(jsonb_build_object(
    'espacio_id', s.espacio_id, 'tipo', 'transferencia', 'fecha', v_fecha,
    'descripcion', 'Recibí ' || public._nombre_san(s.nombre),
    'cuenta_id', s.cuenta_id, 'cuenta_destino_id', p_cuenta,
    'monto', (s.cuota * s.participantes)::text,
    'monto_destino', public._monto_en_cuenta(p_cuenta, s.cuota * s.participantes, v_fecha)
  ));
  update public.sanes set recibido_en = v_fecha where id = p_san;
  return v_mov;
end;
$$;

create or replace function public.marcar_pago_san(p_san uuid, p_ronda smallint, p_turno smallint,
  p_pagado boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  s public.sanes;
begin
  select * into s from public.sanes where id = p_san;
  if s.id is null then
    raise exception 'san_invalido' using errcode = '22023';
  end if;
  perform public.exigir_miembro(s.espacio_id);
  if p_turno = s.mi_turno then
    raise exception 'usa_pagar_cuota' using errcode = '22023';
  end if;
  if p_turno < 1 or p_turno > s.participantes or p_ronda < 1 or p_ronda > public._rondas_san(s) then
    raise exception 'ronda_invalida' using errcode = '22023';
  end if;
  if p_pagado then
    insert into public.san_pagos (espacio_id, san_id, ronda, turno, pagado_en)
    values (s.espacio_id, p_san, p_ronda, p_turno, public.hoy_espacio(s.espacio_id))
    on conflict do nothing;
  else
    delete from public.san_pagos where san_id = p_san and ronda = p_ronda and turno = p_turno;
  end if;
end;
$$;

-- Organizo y cobro mi ronda: es un ingreso, no un ahorro que vuelve.
create function public.cobrar_ronda_san(p_san uuid, p_cuenta uuid, p_fecha date default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  s public.sanes;
  v_mov uuid;
  v_fecha date;
begin
  select * into s from public.sanes where id = p_san for update;
  if s.id is null then
    raise exception 'san_invalido' using errcode = '22023';
  end if;
  perform public.exigir_miembro(s.espacio_id);
  if s.ronda_extra is null or not s.organizo then
    raise exception 'ronda_invalida' using errcode = '22023';
  end if;
  if public._extra_san_cobrada(s) then
    raise exception 'san_ya_recibido' using errcode = '22023';
  end if;
  v_fecha := coalesce(p_fecha, public.hoy_espacio(s.espacio_id));
  v_mov := public.registrar_movimiento(jsonb_build_object(
    'espacio_id', s.espacio_id, 'tipo', 'ingreso', 'fecha', v_fecha,
    'descripcion', 'Por organizar ' || public._nombre_san(s.nombre),
    'cuenta_id', p_cuenta,
    'categoria_id', (select id from public.categorias where espacio_id = s.espacio_id
      and tipo = 'ingreso' and nombre = 'Otros ingresos' and archivada_en is null limit 1),
    'monto', public._monto_en_cuenta(p_cuenta, public._monto_extra_san(s), v_fecha)
  ));
  update public.sanes set extra_movimiento_id = v_mov where id = p_san;
  return v_mov;
end;
$$;
revoke execute on function public.cobrar_ronda_san(uuid, uuid, date) from public, anon;
grant execute on function public.cobrar_ronda_san(uuid, uuid, date) to authenticated;

CREATE OR REPLACE FUNCTION public.eventos(p_espacio uuid, p_desde date, p_hasta date)
 RETURNS TABLE(fecha date, tipo text, titulo text, monto numeric, moneda text, ref_id uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_san public.sanes;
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

  -- SAN: mis cuotas pendientes, mi turno y, si organizo, la ronda que me quedo.
  for r in
    select s.* from public.sanes s
    where s.espacio_id = p_espacio and s.terminado_en is null
      and (s.mi_turno is not null or (s.organizo and s.ronda_extra is not null))
  loop
    v_san := r;
    for n in 1..public._rondas_san(v_san) loop
      d := public.sumar_periodo(r.fecha_inicio, r.frecuencia, n - 1);
      exit when d > p_hasta;
      continue when d < p_desde;
      if r.organizo and n = public._ronda_extra_san(v_san) then
        -- Es para mí: no la pago, la cobro.
        if not public._extra_san_cobrada(v_san) then
          fecha := d; tipo := 'turno_san'; titulo := 'Tu ronda · ' || public._nombre_san(r.nombre);
          monto := public._monto_extra_san(v_san); moneda := e.moneda_base; ref_id := r.id;
          return next;
        end if;
        continue;
      end if;
      continue when r.mi_turno is null;
      if not exists (
        select 1 from public.san_pagos sp where sp.san_id = r.id and sp.ronda = n and sp.turno = r.mi_turno
      ) then
        fecha := d; tipo := 'cuota_san'; titulo := 'Cuota · ' || public._nombre_san(r.nombre);
        monto := -r.cuota; moneda := e.moneda_base; ref_id := r.id;
        return next;
      end if;
      if n = public._mi_ronda_san(v_san) and r.recibido_en is null then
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
