-- Avisos que se perdían o decían algo que no era, y lo que se repite cada mes.
-- 1. Lo que cae en las horas de silencio sale al terminar, también las notificaciones.
-- 2. El presupuesto dice el porcentaje de verdad, y avisa aparte al pasarse.
-- 3. Un pago del día 31 vuelve al 31 después de febrero.
-- 4. Un pase programado entre monedas ya se crea, con la tasa de ese día.
-- 5. Borrar o restaurar la cuota de un SAN lo dice también en el SAN.

-- ------------------------------------------------------------------ horas de silencio

create or replace function public._en_silencio(p_hora int, p_desde smallint, p_hasta smallint) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(case when p_desde <= p_hasta then p_hora >= p_desde and p_hora < p_hasta
    else p_hora >= p_desde or p_hora < p_hasta end, false);
$$;
revoke execute on function public._en_silencio(int, smallint, smallint) from public, anon, authenticated;

create or replace function public._hora_de_salida(p_hora int, p_desde smallint, p_hasta smallint) returns int
language sql immutable set search_path = public as $$
  select case when public._en_silencio(p_hora, p_desde, p_hasta) then p_hasta::int else p_hora end;
$$;
revoke execute on function public._hora_de_salida(int, smallint, smallint) from public, anon, authenticated;

drop function public.recordatorio_espacio(uuid);
create or replace function public.recordatorio_espacio(p_espacio uuid, p_dias_atras int default 0) returns integer
language plpgsql security definer set search_path = public as $$
declare
  hoy date := public.hoy_espacio(p_espacio);
  v_dia date := hoy - p_dias_atras;
  k int;
begin
  if exists (select 1 from public.movimientos where espacio_id = p_espacio and fecha = v_dia
             and tipo <> 'apertura' and borrado_en is null) then
    return 0;
  end if;
  insert into public.avisos (espacio_id, tipo, titulo, cuerpo, ruta, clave, fecha)
  values (p_espacio, 'recordatorio', case when v_dia = hoy then '¿Anotaste lo de hoy?' else '¿Anotaste lo de ayer?' end,
    'Toma menos de un minuto.', '/registrar', 'recordatorio:' || v_dia, hoy)
  on conflict (espacio_id, clave) do nothing;
  get diagnostics k = row_count;
  return k;
end;
$$;
revoke execute on function public.recordatorio_espacio(uuid, int) from public, anon, authenticated;

create or replace function public._trabajo_avisos(p_ahora timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
  r record;
  n int := 0;
  errs int := 0;
  det jsonb := '[]';
  hora int;
  v_noche int;
begin
  insert into public.ejecuciones (trabajo) values ('avisos') returning id into v_id;
  -- La hora, el silencio y el recordatorio diario salen del perfil de quien es dueño del espacio.
  for r in
    select e.id, e.zona_horaria,
           coalesce(p.hora_avisos, 8) as hora_avisos,
           coalesce(p.recordatorio_diario, true) as recordatorio,
           p.silencio_desde, p.silencio_hasta
    from public.espacios e
    left join public.espacio_miembros m on m.espacio_id = e.id and m.rol = 'dueno'
    left join public.perfiles p on p.usuario_id = m.usuario_id
  loop
    begin
      hora := extract(hour from p_ahora at time zone r.zona_horaria);
      -- Lo que cae en las horas de silencio sale apenas terminan; antes no salía nunca.
      if hora = public._hora_de_salida(r.hora_avisos, r.silencio_desde, r.silencio_hasta) then
        n := n + public.evaluar_avisos_espacio(r.id);
      end if;
      v_noche := public._hora_de_salida(20, r.silencio_desde, r.silencio_hasta);
      if hora = v_noche and r.recordatorio then
        -- Si el silencio termina a la mañana siguiente, se pregunta por el día anterior.
        n := n + public.recordatorio_espacio(r.id, case when v_noche < 20 then 1 else 0 end);
      end if;
    exception when others then
      errs := errs + 1;
      det := det || jsonb_build_object('espacio', r.id, 'error', sqlerrm);
    end;
  end loop;
  update public.ejecuciones set fin = now(), procesados = n, errores = errs, detalle = det where id = v_id;
end;
$$;
revoke execute on function public._trabajo_avisos(timestamptz) from public, anon, authenticated;

create or replace function public.trabajo_avisos() returns void
language sql security definer set search_path = public as $$
  select public._trabajo_avisos(now());
$$;
revoke execute on function public.trabajo_avisos() from public, anon, authenticated;

create or replace function public.tomar_notificaciones() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r jsonb;
begin
  with tomados as (
    update public.avisos set enviado_en = now()
    where id in (
      -- En las horas de silencio de quien es dueño, el aviso espera su turno en vez de perderse.
      select a.id from public.avisos a where a.enviado_en is null and not exists (
        select 1 from public.espacios e
        join public.espacio_miembros m on m.espacio_id = e.id and m.rol = 'dueno'
        join public.perfiles p on p.usuario_id = m.usuario_id
        where e.id = a.espacio_id and public._en_silencio(
          extract(hour from now() at time zone e.zona_horaria)::int, p.silencio_desde, p.silencio_hasta))
      order by a.creado_en limit 2000 for update of a skip locked)
    returning id, espacio_id, tipo, titulo, cuerpo, ruta, leido_en, creado_en
  ),
  -- Lo ya leído o de hace un día no interrumpe a nadie: se queda en la app.
  frescos as (
    select * from tomados where leido_en is null and creado_en > now() - interval '24 hours'
  ),
  destinos as (
    select d.token, d.plataforma, d.llaves,
      jsonb_agg(jsonb_build_object('id', a.id, 'titulo', a.titulo, 'cuerpo', a.cuerpo, 'ruta', a.ruta)
        order by a.creado_en, a.id) as avisos
    from frescos a
    join public.espacios e on e.id = a.espacio_id
    join public.espacio_miembros m on m.espacio_id = a.espacio_id
    join public.perfiles p on p.usuario_id = m.usuario_id
    join public.dispositivos d on d.usuario_id = m.usuario_id
    left join public.preferencias_avisos pa on pa.usuario_id = m.usuario_id and pa.tipo = a.tipo
    cross join lateral (select extract(hour from now() at time zone e.zona_horaria)::int as hora) h
    where coalesce(pa.activo, true) and coalesce(pa.push, true)
      and not public._en_silencio(h.hora, p.silencio_desde, p.silencio_hasta)
    group by d.token, d.plataforma, d.llaves
  )
  select coalesce(jsonb_agg(to_jsonb(destinos)), '[]'::jsonb) into r from destinos;
  return r;
end;
$$;

-- ------------------------------------------------------------------ qué dice cada aviso

create or replace function public._en_moneda(p_monto numeric, p_moneda text) returns text
language sql immutable set search_path = public as $$
  select case p_moneda when 'DOP' then 'RD$ ' when 'USD' then 'US$ ' else p_moneda || ' ' end
    || to_char(p_monto, 'FM999,999,999,990.00');
$$;
revoke execute on function public._en_moneda(numeric, text) from public, anon, authenticated;

create or replace function public.evaluar_avisos_espacio(p_espacio uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare
  hoy date := public.hoy_espacio(p_espacio);
  e public.espacios;
  ev record;
  r record;
  n int := 0;
  k int;
  v_res jsonb;
  v_pres jsonb;
  l jsonb;
  v_sin_montos boolean;
  v_total numeric;
  v_gastado numeric;
  v_paso boolean;
  v_pct int;
begin
  select * into e from public.espacios where id = p_espacio;

  select coalesce(bool_or(p.avisos_sin_montos), false) into v_sin_montos
  from public.espacio_miembros m join public.perfiles p on p.usuario_id = m.usuario_id
  where m.espacio_id = p_espacio;

  -- Lo que vence en los próximos 3 días.
  for ev in select * from public.eventos(p_espacio, hoy, hoy + 3) loop
    insert into public.avisos (espacio_id, tipo, titulo, cuerpo, ruta, clave, fecha)
    select p_espacio,
      case ev.tipo
        when 'recurrente' then 'factura_proxima' when 'corte_tarjeta' then 'corte_tarjeta'
        when 'pago_tarjeta' then 'pago_tarjeta' when 'cuota_prestamo' then 'cuota_prestamo'
        when 'cuota_san' then 'cuota_san' when 'vence_certificado' then 'certificado_vence'
      end,
      ev.titulo,
      case when ev.fecha = hoy then 'Es hoy.' when ev.fecha = hoy + 1 then 'Es mañana.'
        else 'Es el ' || to_char(ev.fecha, 'DD/MM') || '.' end
        || case when ev.tipo = 'pago_tarjeta' and not v_sin_montos
          then public._cuanto_pagar(ev.ref_id, ev.moneda) else '' end,
      case when ev.tipo in ('corte_tarjeta', 'pago_tarjeta', 'cuota_prestamo') then '/cuenta/' || ev.ref_id
           when ev.tipo = 'cuota_san' then '/san/' || ev.ref_id
           else '/' end,
      ev.tipo || ':' || coalesce(ev.ref_id::text, '') || ':' || ev.fecha,
      ev.fecha
    where ev.tipo in ('recurrente', 'corte_tarjeta', 'pago_tarjeta', 'cuota_prestamo', 'cuota_san', 'vence_certificado')
      and (ev.tipo <> 'recurrente' or ev.monto < 0)
    on conflict (espacio_id, clave) do nothing;
    get diagnostics k = row_count;
    n := n + k;
  end loop;

  -- Presupuesto: uno al llegar al 80 %, con lo que va de verdad, y otro al pasarse.
  v_pres := public.presupuesto_mes(p_espacio, hoy);
  for l in select * from jsonb_array_elements(v_pres -> 'lineas') loop
    v_total := (l ->> 'planificado')::numeric + (l ->> 'arrastre')::numeric;
    v_gastado := (l ->> 'gastado')::numeric;
    if (l ->> 'planificado')::numeric > 0 and v_gastado > 0 and v_gastado >= 0.8 * v_total then
      v_paso := v_gastado > v_total;
      -- Hacia abajo: 99.6 % todavía no es 100 %.
      v_pct := case when v_total > 0 then floor(100 * v_gastado / v_total) end;
      insert into public.avisos (espacio_id, tipo, titulo, cuerpo, ruta, clave, fecha)
      select p_espacio, 'presupuesto_80',
        c.nombre || case when v_paso then ': te pasaste del presupuesto' when v_pct = 100 then ': llegaste al 100 %'
          else ': vas por el ' || v_pct || ' %' end,
        case
          when v_paso and not v_sin_montos then 'Gastaste ' || public._en_moneda(v_gastado - v_total, e.moneda_base)
            || ' de más este mes' || coalesce(': el ' || v_pct || ' % de lo planificado', '') || '.'
          when v_paso then coalesce('Vas por el ' || v_pct || ' % de lo planificado.', 'Gastaste más de lo planificado.')
          when v_pct = 100 then 'Ya usaste todo lo planificado para este mes.'
          when v_sin_montos then 'Ya usaste casi todo lo planificado para este mes.'
          else 'Te quedan ' || public._en_moneda(v_total - v_gastado, e.moneda_base) || ' para este mes.' end,
        '/plan',
        case when v_paso then 'presupuesto_pasado:' else 'presupuesto_80:' end || c.id || ':' || to_char(hoy, 'YYYY-MM'), hoy
      from public.categorias c where c.id = (l ->> 'categoria_id')::uuid
      on conflict (espacio_id, clave) do nothing;
      get diagnostics k = row_count;
      n := n + k;
    end if;
  end loop;

  -- Cargo duplicado: mismo monto, misma cuenta y misma descripción o comercio el mismo día.
  for r in
    select m1.id, m1.fecha, coalesce(m1.comercio, m1.descripcion) as que
    from public.movimientos m1
    join public.partidas p1 on p1.movimiento_id = m1.id
    where m1.espacio_id = p_espacio and m1.tipo = 'gasto' and m1.borrado_en is null
      and m1.fecha >= hoy - 1 and coalesce(m1.comercio, m1.descripcion) is not null
      and exists (
        select 1 from public.movimientos m2 join public.partidas p2 on p2.movimiento_id = m2.id
        where m2.espacio_id = p_espacio and m2.id <> m1.id and m2.tipo = 'gasto' and m2.borrado_en is null
          and m2.fecha = m1.fecha and p2.cuenta_id = p1.cuenta_id and p2.importe = p1.importe
          and coalesce(m2.comercio, m2.descripcion) = coalesce(m1.comercio, m1.descripcion)
          and m2.creado_en < m1.creado_en
      )
  loop
    insert into public.avisos (espacio_id, tipo, titulo, cuerpo, ruta, clave, fecha)
    values (p_espacio, 'cargo_duplicado', '¿Cargo repetido?',
      'Hay dos gastos iguales en ' || r.que || ' el mismo día. Revisa si uno sobra.',
      '/movimiento/' || r.id, 'cargo_duplicado:' || r.id, r.fecha)
    on conflict (espacio_id, clave) do nothing;
    get diagnostics k = row_count;
    n := n + k;
  end loop;

  -- Metas en riesgo: con fecha, y a este ritmo no se llega.
  for r in
    select m.id, m.nombre, m.objetivo, m.fecha_objetivo, public.apartado_meta(m.id) as apartado, m.creado_en
    from public.metas m
    where m.espacio_id = p_espacio and m.archivada_en is null and m.completada_en is null
      and m.fecha_objetivo is not null and m.fecha_objetivo > hoy
  loop
    if r.apartado < r.objetivo * least(1, greatest(0,
         (hoy - r.creado_en::date)::numeric / nullif(r.fecha_objetivo - r.creado_en::date, 0))) * 0.8 then
      insert into public.avisos (espacio_id, tipo, titulo, cuerpo, ruta, clave, fecha)
      values (p_espacio, 'meta_riesgo', r.nombre || ' va atrasada',
        'A este ritmo no llegas a la fecha. Puedes aportar algo más o mover la fecha.',
        '/meta/' || r.id, 'meta_riesgo:' || r.id || ':' || to_char(hoy, 'IYYY-IW'), hoy)
      on conflict (espacio_id, clave) do nothing;
      get diagnostics k = row_count;
      n := n + k;
    end if;
  end loop;

  -- Movimientos por confirmar de más de un día.
  select count(*) into k from public.movimientos
  where espacio_id = p_espacio and estado = 'por_confirmar' and borrado_en is null and fecha < hoy;
  if k > 0 then
    insert into public.avisos (espacio_id, tipo, titulo, cuerpo, ruta, clave, fecha)
    values (p_espacio, 'por_confirmar', 'Tienes ' || k || ' por confirmar',
      'Confírmalos para que tu saldo esté al día.', '/movimientos?por_confirmar=1',
      'por_confirmar:' || hoy, hoy)
    on conflict (espacio_id, clave) do nothing;
    get diagnostics k = row_count;
    n := n + k;
  end if;

  -- Regalía: una vez en noviembre, cualquier día, si hay sueldo configurado.
  if extract(month from hoy) = 11 and e.salario_mensual is not null then
    insert into public.avisos (espacio_id, tipo, titulo, cuerpo, ruta, clave, fecha)
    values (p_espacio, 'regalia', 'Llega la regalía', 'Antes del 20 de diciembre. Planifica cómo la vas a repartir.',
      '/herramientas/regalia', 'regalia:' || extract(year from hoy), hoy)
    on conflict (espacio_id, clave) do nothing;
    get diagnostics k = row_count;
    n := n + k;
  end if;

  return n;
end;
$$;

-- ------------------------------------------------------------------ lo que se repite

-- El día en que de verdad toca. En febrero, un pago del 31 cae el 28; en marzo vuelve al 31.
alter table public.recurrentes add column dia smallint check (dia between 1 and 31);
update public.recurrentes set dia = extract(day from proxima_fecha);

create or replace function public._en_su_dia(p_fecha date, p_frecuencia text, p_dia smallint) returns date
language sql immutable set search_path = public as $$
  select case when p_frecuencia in ('mensual', 'anual') and p_dia is not null
    then date_trunc('month', p_fecha)::date - 1
      + least(p_dia, extract(day from date_trunc('month', p_fecha) + interval '1 month - 1 day'))::int
    else p_fecha end;
$$;
revoke execute on function public._en_su_dia(date, text, smallint) from public, anon, authenticated;

create or replace function public.tg_recurrente_dia() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Si la persona escoge otra fecha, ese es el día nuevo; si solo avanzó el mes, se queda.
  if new.dia is null or public._en_su_dia(new.proxima_fecha, 'mensual', new.dia) <> new.proxima_fecha then
    new.dia := extract(day from new.proxima_fecha);
  end if;
  return new;
end;
$$;
revoke execute on function public.tg_recurrente_dia() from public, anon, authenticated;
create trigger recurrente_dia before insert or update of proxima_fecha on public.recurrentes
  for each row execute function public.tg_recurrente_dia();

-- Entre monedas, lo que llega se estima con la tasa de ese día; al confirmarlo se corrige.
create or replace function public._monto_en_destino(p_espacio uuid, p_origen uuid, p_destino uuid,
  p_monto numeric, p_fecha date) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  a text := (select moneda from public.cuentas where espacio_id = p_espacio and id = p_origen);
  b text := (select moneda from public.cuentas where espacio_id = p_espacio and id = p_destino);
  v_base text := (select moneda_base from public.espacios where id = p_espacio);
begin
  if a is null or b is null or a = b then
    return null;
  end if;
  return round(p_monto * case when a = v_base then 1 else public.tasa_vigente(p_espacio, a, p_fecha) end
    / case when b = v_base then 1 else public.tasa_vigente(p_espacio, b, p_fecha) end, 2)::text;
end;
$$;
revoke execute on function public._monto_en_destino(uuid, uuid, uuid, numeric, date) from public, anon, authenticated;

create or replace function public.trabajo_recurrentes() returns void
language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
  r record;
  v_mov uuid;
  n int := 0;
  errs int := 0;
  det jsonb := '[]';
  hoy date;
begin
  insert into public.ejecuciones (trabajo) values ('recurrentes') returning id into v_id;
  for r in
    select rc.* from public.recurrentes rc join public.espacios e on e.id = rc.espacio_id
    where rc.activo and rc.proxima_fecha <= (now() at time zone e.zona_horaria)::date
  loop
    begin
      hoy := public.hoy_espacio(r.espacio_id);
      while r.proxima_fecha <= hoy and (r.hasta is null or r.proxima_fecha <= r.hasta) loop
        if not public.periodo_cerrado(r.espacio_id, r.proxima_fecha) then
          insert into public.movimientos (espacio_id, tipo, fecha, descripcion, estado, recurrente_id, solicitud_id)
          values (r.espacio_id, r.tipo, r.proxima_fecha, r.descripcion, 'por_confirmar', r.id,
            -- La solicitud se deriva de la plantilla y la fecha: correr dos veces no duplica.
            md5(r.id::text || r.proxima_fecha::text)::uuid)
          on conflict (espacio_id, solicitud_id) do nothing
          returning id into v_mov;
          if v_mov is not null then
            perform public._escribir_libro(r.espacio_id, v_mov, jsonb_build_object(
              'tipo', r.tipo, 'fecha', r.proxima_fecha, 'cuenta_id', r.cuenta_id,
              'cuenta_destino_id', r.cuenta_destino_id, 'monto', r.monto::text,
              'monto_destino', public._monto_en_destino(r.espacio_id, r.cuenta_id, r.cuenta_destino_id, r.monto, r.proxima_fecha),
              -- Una categoría archivada no detiene el pago: entra sin categoría.
              'categoria_id', (select k.id from public.categorias k where k.id = r.categoria_id and k.archivada_en is null)));
            n := n + 1;
          end if;
        end if;
        r.proxima_fecha := public._en_su_dia(public.sumar_periodo(r.proxima_fecha, r.frecuencia, 1), r.frecuencia, r.dia);
      end loop;
      update public.recurrentes set proxima_fecha = r.proxima_fecha,
        activo = (r.hasta is null or r.proxima_fecha <= r.hasta)
      where id = r.id;
    exception when others then
      errs := errs + 1;
      det := det || jsonb_build_object('recurrente', r.id, 'error', sqlerrm);
    end;
  end loop;
  update public.ejecuciones set fin = now(), procesados = n, errores = errs, detalle = det where id = v_id;
end;
$$;

create or replace function public.confirmar_movimiento(p_id uuid, p jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  m public.movimientos;
  v_destino uuid;
  v jsonb;
begin
  select * into m from public.movimientos where id = p_id;
  if m.id is null or m.borrado_en is not null then
    raise exception 'movimiento_no_encontrado' using errcode = '22023';
  end if;
  perform public.exigir_miembro(m.espacio_id);
  if m.estado = 'confirmado' then
    return;
  end if;
  -- Confirmarlo le cambiaría las cifras a un mes que la persona ya cerró.
  if public.periodo_cerrado(m.espacio_id, m.fecha) then
    raise exception 'periodo_cerrado' using errcode = '22023';
  end if;
  if p ? 'monto' or p ? 'fecha' or p ? 'cuenta_id' then
    select cuenta_id into v_destino from public.partidas
    where movimiento_id = p_id and importe > 0 and m.tipo in ('transferencia', 'pago_deuda') limit 1;
    v := jsonb_build_object(
      'tipo', m.tipo,
      'cuenta_id', coalesce(p ->> 'cuenta_id', (select cuenta_id::text from public.partidas
         where movimiento_id = p_id order by importe asc limit 1)),
      'cuenta_destino_id', v_destino,
      'monto', coalesce(p ->> 'monto', (select abs(importe)::text from public.partidas
         where movimiento_id = p_id order by importe asc limit 1)),
      'categoria_id', (select categoria_id::text from public.movimiento_categorias
         where movimiento_id = p_id limit 1),
      'fecha', coalesce(p ->> 'fecha', m.fecha::text)
    );
    if v_destino is not null then
      v := v || jsonb_build_object('monto_destino', coalesce(p ->> 'monto_destino', public._monto_en_destino(
        m.espacio_id, (v ->> 'cuenta_id')::uuid, v_destino, (v ->> 'monto')::numeric, (v ->> 'fecha')::date)));
    end if;
    perform public.editar_movimiento(p_id, v);
  end if;
  update public.movimientos set estado = 'confirmado' where id = p_id;
end;
$$;

-- ------------------------------------------------------------------ SAN y metas

create or replace function public.borrar_movimiento(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m public.movimientos;
  v_san jsonb;
begin
  select * into m from public.movimientos where id = p_id;
  if m.id is null then
    raise exception 'movimiento_no_encontrado' using errcode = '22023';
  end if;
  perform public.exigir_miembro(m.espacio_id);
  if m.tipo = 'apertura' then
    raise exception 'apertura_no_se_borra' using errcode = '22023';
  end if;
  if public.periodo_cerrado(m.espacio_id, m.fecha) then
    raise exception 'periodo_cerrado' using errcode = '22023';
  end if;
  if m.borrado_en is not null then
    return;
  end if;
  update public.movimientos set borrado_en = now() where id = p_id;
  -- Si era una cuota o lo recibido de un SAN, el SAN también lo desmarca.
  with cuota as (
    delete from public.san_pagos where movimiento_id = p_id returning san_id, ronda, turno, pagado_en
  )
  select to_jsonb(cuota) into v_san from cuota;
  if v_san is null and m.tipo = 'transferencia' then
    update public.sanes s set recibido_en = null
    where s.espacio_id = m.espacio_id and s.recibido_en = m.fecha and exists (
      select 1 from public.partidas pa where pa.movimiento_id = p_id and pa.cuenta_id = s.cuenta_id and pa.importe < 0)
    returning jsonb_build_object('san_id', s.id, 'recibido_en', m.fecha) into v_san;
  end if;
  perform public._anotar(m.espacio_id, 'borrar', 'movimiento', p_id, coalesce(v_san, '{}'));
end;
$$;

create or replace function public.restaurar_movimiento(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m public.movimientos;
  v_san jsonb;
begin
  select * into m from public.movimientos where id = p_id;
  if m.id is null then
    raise exception 'movimiento_no_encontrado' using errcode = '22023';
  end if;
  perform public.exigir_miembro(m.espacio_id);
  if public.periodo_cerrado(m.espacio_id, m.fecha) then
    raise exception 'periodo_cerrado' using errcode = '22023';
  end if;
  if m.borrado_en is null then
    return;
  end if;
  select detalle into v_san from public.bitacora
  where espacio_id = m.espacio_id and entidad_id = p_id and accion = 'borrar' and entidad = 'movimiento'
  order by id desc limit 1;
  if v_san ? 'ronda' then
    insert into public.san_pagos (espacio_id, san_id, ronda, turno, pagado_en, movimiento_id)
    select m.espacio_id, s.id, (v_san ->> 'ronda')::smallint, (v_san ->> 'turno')::smallint,
      (v_san ->> 'pagado_en')::date, p_id
    from public.sanes s where s.id = (v_san ->> 'san_id')::uuid
    on conflict do nothing;
    -- Mientras estaba en la papelera se pagó de nuevo: restaurarla la contaría dos veces.
    if not found and exists (select 1 from public.sanes where id = (v_san ->> 'san_id')::uuid) then
      raise exception 'cuota_ya_pagada' using errcode = '22023';
    end if;
  elsif v_san ? 'recibido_en' then
    if exists (select 1 from public.sanes where id = (v_san ->> 'san_id')::uuid and recibido_en is not null) then
      raise exception 'san_ya_recibido' using errcode = '22023';
    end if;
    update public.sanes set recibido_en = (v_san ->> 'recibido_en')::date where id = (v_san ->> 'san_id')::uuid;
  end if;
  update public.movimientos set borrado_en = null where id = p_id;
  perform public._anotar(m.espacio_id, 'restaurar', 'movimiento', p_id);
end;
$$;

create or replace function public.anular_cuota_san(p_san uuid, p_ronda smallint) returns void
language plpgsql security definer set search_path = public as $$
declare
  s public.sanes;
  v_mov uuid;
begin
  select * into s from public.sanes where id = p_san;
  if s.id is null then
    raise exception 'san_invalido' using errcode = '22023';
  end if;
  perform public.exigir_miembro(s.espacio_id);
  if s.mi_turno is null then
    raise exception 'san_sin_turno' using errcode = '22023';
  end if;
  select movimiento_id into v_mov from public.san_pagos
  where san_id = p_san and ronda = p_ronda and turno = s.mi_turno;
  if not found then
    raise exception 'cuota_no_pagada' using errcode = '22023';
  end if;
  -- Borrar el movimiento ya desmarca la cuota, y así restaurarlo la vuelve a marcar.
  if v_mov is not null then
    perform public.borrar_movimiento(v_mov);
  end if;
  delete from public.san_pagos where san_id = p_san and ronda = p_ronda and turno = s.mi_turno;
end;
$$;

create or replace function public.mover_meta(p_meta uuid, p_monto text, p_solicitud uuid default null::uuid, p_fecha date default null::date, p_nota text default null::text) returns void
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
  -- Un reintento del mismo aporte ya está hecho: no se vuelve a medir contra el tope.
  if p_solicitud is not null and exists (
    select 1 from public.meta_aportes where espacio_id = m.espacio_id and solicitud_id = p_solicitud) then
    return;
  end if;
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
