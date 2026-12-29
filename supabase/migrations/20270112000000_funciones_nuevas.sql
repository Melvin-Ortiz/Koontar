-- Koontar 2.0 · Funciones nuevas: el corte real de la tarjeta, facturas con foto, los números
-- de cuenta que la app aprende, los cobros que la persona quitó de su lista, la tasa del día y
-- los avisos del banco que llegan por correo.

-- ------------------------------------------------------------------ tablas

-- Lo que dice el estado de una tarjeta en cada corte.
create table public.cortes_tarjeta (
  espacio_id uuid not null references public.espacios on delete cascade,
  cuenta_id uuid not null,
  corte date not null,
  fecha_limite date check (fecha_limite is null or fecha_limite between corte and corte + 60),
  deuda numeric(18, 2) check (deuda >= 0),
  pago_minimo numeric(18, 2) check (pago_minimo >= 0),
  limite numeric(18, 2) check (limite > 0),
  creado_en timestamptz not null default now(),
  primary key (cuenta_id, corte),
  foreign key (espacio_id, cuenta_id) references public.cuentas (espacio_id, id) on delete cascade
);
create index cortes_tarjeta_espacio on public.cortes_tarjeta (espacio_id);

-- Los datos de la factura de un gasto. La foto no se guarda: se lee en el teléfono.
create table public.facturas (
  movimiento_id uuid primary key,
  espacio_id uuid not null references public.espacios on delete cascade,
  comercio text check (char_length(comercio) <= 120),
  rnc text check (rnc ~ '^(\d{9}|\d{11})$'),
  ncf text check (ncf ~ '^(B\d{10}|E\d{12})$'),
  itbis numeric(18, 2) check (itbis >= 0),
  total numeric(18, 2) check (total > 0),
  electronica boolean not null default false,
  creado_en timestamptz not null default now(),
  foreign key (espacio_id, movimiento_id) references public.movimientos (espacio_id, id) on delete cascade
);
create index facturas_ncf on public.facturas (espacio_id, ncf) where ncf is not null;

-- De qué cuenta son los últimos cuatro que trae un aviso (la tarjeta de débito tiene los suyos).
create table public.numeros_cuenta (
  espacio_id uuid not null references public.espacios on delete cascade,
  ultimos4 text not null check (ultimos4 ~ '^\d{4}$'),
  -- Vacío cuando no se supo el banco.
  institucion_id text not null default '',
  cuenta_id uuid not null,
  primary key (espacio_id, ultimos4, institucion_id),
  foreign key (espacio_id, cuenta_id) references public.cuentas (espacio_id, id) on delete cascade
);
create index numeros_cuenta_cuenta on public.numeros_cuenta (espacio_id, cuenta_id);

create table public.cobros_ignorados (
  espacio_id uuid not null references public.espacios on delete cascade,
  clave text not null check (char_length(clave) between 3 and 120),
  creado_en timestamptz not null default now(),
  primary key (espacio_id, clave)
);

-- La dirección de correo de cada espacio para los avisos del banco. Quien la tenga puede
-- mandarle avisos: por eso es larga, al azar, y se puede cambiar.
create table public.buzones (
  espacio_id uuid primary key references public.espacios on delete cascade,
  token text not null unique check (token ~ '^[a-z0-9]{20}$'),
  -- El código con que Gmail confirma el reenvío, para mostrarlo en la app.
  codigo_reenvio text check (codigo_reenvio ~ '^\d{6,12}$'),
  creado_en timestamptz not null default now()
);

create table public.correos_banco (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references public.espacios on delete cascade,
  -- Repetir la entrega del mismo correo no lo duplica.
  huella text not null,
  de text not null check (char_length(de) <= 200),
  asunto text not null check (char_length(asunto) <= 300),
  texto text not null check (char_length(texto) <= 20000),
  creado_en timestamptz not null default now(),
  unique (espacio_id, huella)
);
create index correos_banco_espacio on public.correos_banco (espacio_id, creado_en desc);

alter table public.tasas_cambio add column origen text not null default 'persona'
  check (origen in ('persona', 'banco_central'));
alter table public.espacios add column tasa_automatica boolean not null default true;
grant update (tasa_automatica) on public.espacios to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['cortes_tarjeta', 'facturas', 'numeros_cuenta', 'cobros_ignorados',
    'buzones', 'correos_banco'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy miembros_leen on public.%I for select to authenticated
      using (espacio_id in (select public.mis_espacios()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  -- Un correo ya revisado se borra, y un cobro quitado de la lista puede volver.
  foreach t in array array['cobros_ignorados', 'correos_banco'] loop
    execute format('create policy miembros_borran on public.%I for delete to authenticated
      using (espacio_id in (select public.mis_espacios()))', t);
    execute format('grant delete on public.%I to authenticated', t);
  end loop;
end;
$$;
create policy miembros_insertan on public.cobros_ignorados for insert to authenticated
  with check (espacio_id in (select public.mis_espacios()));
grant insert on public.cobros_ignorados to authenticated;

-- ------------------------------------------------------------------ el corte de la tarjeta

-- Guarda lo que dice el estado y completa la tarjeta con lo que le falte (límite, día de corte
-- y día de pago). No cambia lo que la persona ya escribió, salvo el límite si el banco lo subió
-- o lo bajó en un estado más nuevo.
create or replace function public.guardar_corte(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  c public.cuentas;
  v_corte date := (p ->> 'corte')::date;
  v_limite date := nullif(p ->> 'fecha_limite', '')::date;
  v_credito numeric := nullif(p ->> 'limite', '')::numeric;
  v_nuevo boolean;
begin
  select * into c from public.cuentas where id = (p ->> 'cuenta_id')::uuid;
  if c.id is null or c.tipo <> 'tarjeta' then
    raise exception 'cuenta_invalida' using errcode = '22023';
  end if;
  perform public.exigir_miembro(c.espacio_id);
  if v_corte is null or v_corte > public.hoy_espacio(c.espacio_id) + 1 or v_corte < date '1990-01-01' then
    raise exception 'fecha_fuera_de_rango' using errcode = '22023';
  end if;
  -- Una fecha límite que no tiene sentido se deja fuera: vale más sin ella que con una mala.
  if v_limite is not null and v_limite not between v_corte and v_corte + 60 then
    v_limite := null;
  end if;
  if v_credito <= 0 then
    v_credito := null;
  end if;
  v_nuevo := not exists (select 1 from public.cortes_tarjeta x where x.cuenta_id = c.id and x.corte > v_corte);
  insert into public.cortes_tarjeta (espacio_id, cuenta_id, corte, fecha_limite, deuda, pago_minimo, limite)
  values (c.espacio_id, c.id, v_corte, v_limite,
    greatest(nullif(p ->> 'deuda', '')::numeric, 0), greatest(nullif(p ->> 'pago_minimo', '')::numeric, 0), v_credito)
  on conflict (cuenta_id, corte) do update set
    fecha_limite = coalesce(excluded.fecha_limite, cortes_tarjeta.fecha_limite),
    deuda = coalesce(excluded.deuda, cortes_tarjeta.deuda),
    pago_minimo = coalesce(excluded.pago_minimo, cortes_tarjeta.pago_minimo),
    limite = coalesce(excluded.limite, cortes_tarjeta.limite);
  update public.cuentas set
    dia_corte = coalesce(dia_corte, extract(day from v_corte)::int),
    dia_pago = coalesce(dia_pago, extract(day from v_limite)::int),
    limite_credito = case when v_nuevo then coalesce(v_credito, limite_credito) else coalesce(limite_credito, v_credito) end
  where id = c.id;
end;
$$;
revoke execute on function public.guardar_corte(jsonb) from public, anon;
grant execute on function public.guardar_corte(jsonb) to authenticated;

-- Igual que antes, pero con las cifras del banco cuando las hay.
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
    and m.fecha > ult_corte and pa.importe > 0;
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
    'tasa_anual', c.tasa_anual::text,
    -- La tarjeta se agregó después del último corte: Koontar todavía no sabe cuánto quedó
    -- al corte, así que no puede decir cuánto pagar ni dar por pagado ese corte.
    'sin_corte', b.cuenta_id is null and not hay_antes and saldo_actual < 0,
    -- Las cifras salen del estado del banco y no de una cuenta de Koontar.
    'del_banco', b.cuenta_id is not null
  );
end;
$$;
revoke execute on function public.estado_tarjeta(uuid) from public, anon;
grant execute on function public.estado_tarjeta(uuid) to authenticated, service_role;

-- El monto a pagar para el aviso de una tarjeta que vence.
create or replace function public._cuanto_pagar(p_cuenta uuid, p_moneda text) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  t jsonb := public.estado_tarjeta(p_cuenta);
  s text := case p_moneda when 'DOP' then 'RD$ ' when 'USD' then 'US$ ' else p_moneda || ' ' end;
  v_total numeric := (t ->> 'pago_sin_intereses')::numeric;
  v_min numeric := (t ->> 'pago_minimo')::numeric;
begin
  return ' Paga ' || s || to_char(v_total, 'FM999,999,999,990.00') || ' para no tener intereses'
    || case when v_min > 0 and v_min < v_total
      then ', o al menos ' || s || to_char(v_min, 'FM999,999,999,990.00') else '' end || '.';
end;
$$;
revoke execute on function public._cuanto_pagar(uuid, text) from public, anon, authenticated;

create or replace function public.evaluar_avisos_espacio(p_espacio uuid) returns int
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

  -- Presupuesto al 80 % o más.
  v_pres := public.presupuesto_mes(p_espacio, hoy);
  for l in select * from jsonb_array_elements(v_pres -> 'lineas') loop
    if (l ->> 'planificado')::numeric > 0
       and (l ->> 'gastado')::numeric >= 0.8 * ((l ->> 'planificado')::numeric + (l ->> 'arrastre')::numeric) then
      insert into public.avisos (espacio_id, tipo, titulo, cuerpo, ruta, clave, fecha)
      select p_espacio, 'presupuesto_80', c.nombre || ': vas por el 80 %',
        'Ya usaste casi todo lo planificado para este mes.', '/plan',
        'presupuesto_80:' || c.id || ':' || to_char(hoy, 'YYYY-MM'), hoy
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

  -- Regalía: aviso en noviembre si hay sueldo configurado.
  if extract(month from hoy) = 11 and extract(day from hoy) = 1 and e.salario_mensual is not null then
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
revoke execute on function public.evaluar_avisos_espacio(uuid) from public, anon, authenticated;
grant execute on function public.evaluar_avisos_espacio(uuid) to service_role;

-- ------------------------------------------------------------------ anotar

-- Registra un movimiento con lo que la app leyó de él: los datos de la factura y de qué cuenta
-- son los números del aviso. Todo en un paso, para que no quede a medias.
create or replace function public.anotar_movimiento(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_espacio uuid := (p ->> 'espacio_id')::uuid;
  v_id uuid;
  f jsonb := p -> 'factura';
  n jsonb := p -> 'numero';
  v_ncf text := upper(nullif(f ->> 'ncf', ''));
  v_otro uuid;
begin
  perform public.exigir_miembro(v_espacio);
  if jsonb_typeof(f) = 'object' and v_ncf is not null and not coalesce((p ->> 'repetir')::boolean, false) then
    -- La misma factura dos veces: se avisa en vez de duplicar el gasto. Volver a mandar la
    -- misma solicitud no cuenta como repetirla.
    select x.movimiento_id into v_otro from public.facturas x
    join public.movimientos m on m.id = x.movimiento_id
    where x.espacio_id = v_espacio and x.ncf = v_ncf
      and x.rnc is not distinct from nullif(f ->> 'rnc', '') and m.borrado_en is null
      and m.solicitud_id is distinct from (p ->> 'solicitud_id')::uuid
    limit 1;
    if v_otro is not null then
      raise exception 'factura_repetida:%', v_otro using errcode = '22023';
    end if;
  end if;
  v_id := public.registrar_movimiento(p - 'factura' - 'numero' - 'repetir');
  if jsonb_typeof(f) = 'object' then
    insert into public.facturas (movimiento_id, espacio_id, comercio, rnc, ncf, itbis, total, electronica)
    values (v_id, v_espacio, left(nullif(btrim(f ->> 'comercio'), ''), 120), nullif(f ->> 'rnc', ''), v_ncf,
      nullif(f ->> 'itbis', '')::numeric, nullif(f ->> 'total', '')::numeric,
      coalesce((f ->> 'electronica')::boolean, false))
    on conflict (movimiento_id) do nothing;
  end if;
  if jsonb_typeof(n) = 'object' then
    insert into public.numeros_cuenta (espacio_id, ultimos4, institucion_id, cuenta_id)
    values (v_espacio, n ->> 'ultimos4', coalesce(n ->> 'institucion_id', ''), (n ->> 'cuenta_id')::uuid)
    on conflict (espacio_id, ultimos4, institucion_id) do update set cuenta_id = excluded.cuenta_id;
  end if;
  return v_id;
end;
$$;
revoke execute on function public.anotar_movimiento(jsonb) from public, anon;
grant execute on function public.anotar_movimiento(jsonb) to authenticated;

-- ------------------------------------------------------------------ la tasa del día

-- La automática nunca pisa una que la persona puso a mano ese día.
create or replace function public.fijar_tasa(p_espacio uuid, p_moneda text, p_tasa text,
  p_fecha date default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_miembro(p_espacio);
  if p_tasa !~ '^\d{1,10}(\.\d{1,8})?$' or p_tasa::numeric <= 0 then
    raise exception 'tasa_invalida' using errcode = '22023';
  end if;
  insert into public.tasas_cambio (espacio_id, moneda, fecha, tasa, origen)
  values (p_espacio, p_moneda, coalesce(p_fecha, public.hoy_espacio(p_espacio)), p_tasa::numeric, 'persona')
  on conflict (espacio_id, moneda, fecha) do update
    set tasa = excluded.tasa, creado_en = now(), origen = 'persona';
end;
$$;

create or replace function public.poner_tasa_del_dia(p_espacio uuid, p_moneda text, p_tasa text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  hoy date := public.hoy_espacio(p_espacio);
  v_antes numeric;
  v_nueva numeric;
  k int;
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
  values (p_espacio, p_moneda, hoy, v_nueva, 'banco_central')
  on conflict (espacio_id, moneda, fecha) do update set tasa = excluded.tasa, creado_en = now()
    where tasas_cambio.origen <> 'persona';
  get diagnostics k = row_count;
  return k > 0;
end;
$$;
revoke execute on function public.poner_tasa_del_dia(uuid, text, text) from public, anon;
grant execute on function public.poner_tasa_del_dia(uuid, text, text) to authenticated;

-- ------------------------------------------------------------------ avisos del banco por correo

create or replace function public._token_buzon() returns text
language sql volatile set search_path = public as $$
  -- 100 bits al azar en letras y números fáciles de copiar (sin 0/o ni 1/l).
  select string_agg(substr('23456789abcdefghijkmnpqrstuvwxyz', 1 + (get_byte(b, i) & 31), 1), '')
  from (select decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex') as b) x,
    -- Los bytes 6 y 8 de un UUID son fijos en parte: se saltan.
    unnest(array[0, 1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 25]) i;
$$;
revoke execute on function public._token_buzon() from public, anon, authenticated;

-- La dirección del espacio. Se crea la primera vez que la persona la pide; con p_nueva, la de
-- antes deja de recibir.
create or replace function public.abrir_buzon(p_espacio uuid, p_nueva boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare
  v text;
begin
  perform public.exigir_miembro(p_espacio);
  insert into public.buzones (espacio_id, token) values (p_espacio, public._token_buzon())
  on conflict (espacio_id) do update set
    token = case when p_nueva then excluded.token else buzones.token end,
    codigo_reenvio = case when p_nueva then null else buzones.codigo_reenvio end
  returning token into v;
  return v;
end;
$$;
revoke execute on function public.abrir_buzon(uuid, boolean) from public, anon;
grant execute on function public.abrir_buzon(uuid, boolean) to authenticated;

create or replace function public.cerrar_buzon(p_espacio uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.exigir_miembro(p_espacio);
  delete from public.buzones where espacio_id = p_espacio;
  delete from public.correos_banco where espacio_id = p_espacio;
end;
$$;
revoke execute on function public.cerrar_buzon(uuid) from public, anon;
grant execute on function public.cerrar_buzon(uuid) to authenticated;

-- La llama solo la función `correo` (supabase/functions) con la dirección a la que llegó. Conocer la dirección es lo
-- único que hace falta, igual que con cualquier correo: por eso nada se registra solo, la
-- persona lo revisa. Un correo con un código de seguridad se descarta sin guardarlo.
create or replace function public.recibir_correo(p_token text, p_de text, p_asunto text, p_texto text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_espacio uuid;
  v_todo text := lower(translate(coalesce(p_asunto, '') || ' ' || coalesce(p_texto, ''),
    'ÁÉÍÓÚáéíóú', 'AEIOUaeiou'));
  v_codigo text;
  k int;
begin
  select espacio_id into v_espacio from public.buzones where token = lower(btrim(p_token));
  if v_espacio is null then
    return 'sin_buzon';
  end if;
  if p_de ~* '@google\.com>?$' and p_de ~* 'forwarding' then
    v_codigo := substring(coalesce(p_asunto, '') || ' ' || coalesce(p_texto, '') from '\m(\d{6,12})\M');
    update public.buzones set codigo_reenvio = v_codigo where espacio_id = v_espacio and v_codigo is not null;
    return 'reenvio';
  end if;
  if v_todo ~ 'codigo (de |unico |temporal |para )?(de )?(verific|validac|segur|autorizar|activac|confirmar|acceso|un solo uso|temporal)'
     or v_todo ~ '\motp\M|clave (dinamica|temporal|de un solo uso)|no (lo |la )?compartas (este|tu|el) codigo' then
    return 'codigo';
  end if;
  if (select count(*) from public.correos_banco
      where espacio_id = v_espacio and creado_en > now() - interval '1 day') >= 200 then
    return 'demasiados';
  end if;
  insert into public.correos_banco (espacio_id, huella, de, asunto, texto)
  values (v_espacio, md5(coalesce(p_asunto, '') || '|' || coalesce(p_texto, '')),
    left(coalesce(p_de, ''), 200), left(coalesce(p_asunto, ''), 300), left(coalesce(p_texto, ''), 20000))
  on conflict (espacio_id, huella) do nothing;
  get diagnostics k = row_count;
  return case when k > 0 then 'guardado' else 'repetido' end;
end;
$$;
revoke execute on function public.recibir_correo(text, text, text, text) from public, anon, authenticated;
grant execute on function public.recibir_correo(text, text, text, text) to service_role;

-- Lo que nadie revisó en un mes se borra solo.
create or replace function public.trabajo_correos() returns void
language sql security definer set search_path = public as $$
  delete from public.correos_banco where creado_en < now() - interval '30 days';
$$;
revoke execute on function public.trabajo_correos() from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('koontar-correos', '25 7 * * *', 'select public.trabajo_correos()');
  end if;
end;
$$;

-- ------------------------------------------------------------------ exportar

-- Igual que antes, con lo nuevo. La dirección del buzón no va: es una llave.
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
