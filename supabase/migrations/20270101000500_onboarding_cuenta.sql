-- Koontar 2.0 · Onboarding, legales, avisos, dispositivos, exportar y borrar la cuenta.

-- ------------------------------------------------------------------ categorías por defecto

-- Las categorías con las que nace un espacio. Pensadas para RD; se editan después.
create or replace function public._sembrar_categorias(p_espacio uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.categorias (espacio_id, nombre, tipo, grupo, icono, orden, sistema) values
    (p_espacio, 'Colmado y comida', 'gasto', 'flexible', 'basket', 10, null),
    (p_espacio, 'Supermercado', 'gasto', 'flexible', 'shopping-cart', 11, null),
    (p_espacio, 'Transporte', 'gasto', 'flexible', 'bus', 12, null),
    (p_espacio, 'Combustible', 'gasto', 'flexible', 'gas-pump', 13, null),
    (p_espacio, 'Alquiler o hipoteca', 'gasto', 'fijo', 'house', 20, null),
    (p_espacio, 'Luz', 'gasto', 'fijo', 'lightning', 21, null),
    (p_espacio, 'Agua', 'gasto', 'fijo', 'drop', 22, null),
    (p_espacio, 'Internet y teléfono', 'gasto', 'fijo', 'wifi-high', 23, null),
    (p_espacio, 'Recargas', 'gasto', 'flexible', 'device-mobile', 24, null),
    (p_espacio, 'Colegio y estudios', 'gasto', 'fijo', 'graduation-cap', 30, null),
    (p_espacio, 'Salud y farmacia', 'gasto', 'flexible', 'first-aid', 31, null),
    (p_espacio, 'Seguros', 'gasto', 'fijo', 'shield-check', 32, null),
    (p_espacio, 'Suscripciones', 'gasto', 'fijo', 'play-circle', 33, null),
    (p_espacio, 'Salidas', 'gasto', 'flexible', 'fork-knife', 40, null),
    (p_espacio, 'Ropa y cuidado personal', 'gasto', 'flexible', 't-shirt', 41, null),
    (p_espacio, 'Hogar', 'gasto', 'flexible', 'couch', 42, null),
    (p_espacio, 'Ayuda a la familia', 'gasto', 'flexible', 'hand-heart', 43, null),
    (p_espacio, 'Regalos', 'gasto', 'flexible', 'gift', 44, null),
    (p_espacio, 'Marbete e impuestos', 'gasto', 'fijo', 'receipt', 45, null),
    (p_espacio, 'Mascotas', 'gasto', 'flexible', 'paw-print', 46, null),
    (p_espacio, 'Otros gastos', 'gasto', 'flexible', 'dots-three-circle', 90, null),
    (p_espacio, 'Intereses y cargos', 'gasto', 'fijo', 'percent', 95, 'intereses'),
    (p_espacio, 'Sin categoría', 'gasto', 'flexible', 'question', 99, 'sin_categoria'),
    (p_espacio, 'Sueldo', 'ingreso', null, 'briefcase', 10, null),
    (p_espacio, 'Negocio y ventas', 'ingreso', null, 'storefront', 11, null),
    (p_espacio, 'Remesas recibidas', 'ingreso', null, 'globe-hemisphere-west', 12, null),
    (p_espacio, 'Regalía', 'ingreso', null, 'confetti', 13, null),
    (p_espacio, 'Intereses ganados', 'ingreso', null, 'chart-line-up', 14, null),
    (p_espacio, 'Otros ingresos', 'ingreso', null, 'plus-circle', 90, null);
end;
$$;
revoke execute on function public._sembrar_categorias(uuid) from public, anon, authenticated;

-- Favoritos iniciales para registrar en un toque.
create or replace function public._sembrar_favoritos(p_espacio uuid) returns void
language sql security definer set search_path = public as $$
  insert into public.favoritos (espacio_id, nombre, tipo, categoria_id, orden)
  select p_espacio, f.nombre, 'gasto', c.id, f.orden
  from (values ('Colmado', 'Colmado y comida', 1), ('Pasaje', 'Transporte', 2),
               ('Recarga', 'Recargas', 3), ('Súper', 'Supermercado', 4)) f(nombre, categoria, orden)
  join public.categorias c on c.espacio_id = p_espacio and c.nombre = f.categoria and c.tipo = 'gasto';
$$;
revoke execute on function public._sembrar_favoritos(uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ onboarding

-- Crea el espacio de la persona en un solo paso.
-- p: nombre (de la persona), pais, moneda, zona_horaria, usa_dolares, tasa_usd,
--    frecuencia_cobro, dias_cobro [int], proximo_cobro, experiencia, objetivo, vista,
--    cuentas [{nombre, tipo, institucion_id, moneda, saldo, limite_credito, dia_corte, dia_pago}]
create or replace function public.completar_onboarding(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.usuario_actual();
  v_espacio uuid;
  v_pais public.paises;
  v_moneda text;
  c jsonb;
  v_primera boolean := true;
  v_cuenta uuid;
begin
  -- Una persona termina el onboarding una vez: si ya tiene espacio, se devuelve ese.
  select espacio_id into v_espacio from public.espacio_miembros where usuario_id = v_uid limit 1;
  if v_espacio is not null then
    return v_espacio;
  end if;

  select * into v_pais from public.paises where codigo = coalesce(nullif(p ->> 'pais', ''), 'DO');
  if v_pais.codigo is null then
    raise exception 'pais_invalido' using errcode = '22023';
  end if;
  v_moneda := coalesce(nullif(p ->> 'moneda', ''), v_pais.moneda);
  if not exists (select 1 from public.monedas where codigo = v_moneda) then
    raise exception 'moneda_invalida' using errcode = '22023';
  end if;

  insert into public.espacios (nombre, pais, moneda_base, zona_horaria, frecuencia_cobro, dias_cobro,
    proximo_cobro, experiencia, objetivo, creado_por)
  values (
    'Mis finanzas', v_pais.codigo, v_moneda,
    coalesce(nullif(p ->> 'zona_horaria', ''), v_pais.zona_horaria),
    coalesce(nullif(p ->> 'frecuencia_cobro', ''), 'quincenal'),
    coalesce((select array_agg(x::smallint) from jsonb_array_elements_text(p -> 'dias_cobro') x),
      case coalesce(nullif(p ->> 'frecuencia_cobro', ''), 'quincenal')
        when 'quincenal' then '{15,30}'::smallint[] when 'mensual' then '{30}'::smallint[] else '{}'::smallint[] end),
    nullif(p ->> 'proximo_cobro', '')::date,
    nullif(p ->> 'experiencia', ''), nullif(p ->> 'objetivo', ''), v_uid
  ) returning id into v_espacio;

  insert into public.espacio_miembros (espacio_id, usuario_id, rol) values (v_espacio, v_uid, 'dueno');
  perform public._sembrar_categorias(v_espacio);

  if coalesce((p ->> 'usa_dolares')::boolean, false) and v_moneda <> 'USD'
     and nullif(p ->> 'tasa_usd', '') is not null then
    perform public.fijar_tasa(v_espacio, 'USD', p ->> 'tasa_usd');
  end if;

  if jsonb_typeof(p -> 'cuentas') = 'array' then
    for c in select * from jsonb_array_elements(p -> 'cuentas') loop
      v_cuenta := public.crear_cuenta(c || jsonb_build_object(
        'espacio_id', v_espacio,
        'principal', v_primera and (c ->> 'tipo') in ('efectivo', 'banco')
      ));
      if (c ->> 'tipo') in ('efectivo', 'banco') then
        v_primera := false;
      end if;
    end loop;
  end if;
  perform public._sembrar_favoritos(v_espacio);

  update public.perfiles set
    nombre = coalesce(nullif(left(btrim(coalesce(p ->> 'nombre', '')), 60), ''), nombre),
    vista = coalesce(nullif(p ->> 'vista', ''), vista),
    espacio_activo = v_espacio
  where usuario_id = v_uid;

  return v_espacio;
end;
$$;
revoke execute on function public.completar_onboarding(jsonb) from public, anon;
grant execute on function public.completar_onboarding(jsonb) to authenticated;

-- ------------------------------------------------------------------ legales

create table public.aceptaciones_legales (
  usuario_id uuid not null references auth.users on delete cascade,
  documento text not null check (documento in ('terminos', 'privacidad', 'transferencia_datos')),
  version text not null check (char_length(version) between 1 and 20),
  aceptado_en timestamptz not null default now(),
  primary key (usuario_id, documento, version)
);
alter table public.aceptaciones_legales enable row level security;
create policy propias_leer on public.aceptaciones_legales for select to authenticated
  using (usuario_id = (select auth.uid()));
create policy propias_insertar on public.aceptaciones_legales for insert to authenticated
  with check (usuario_id = (select auth.uid()));
revoke all on public.aceptaciones_legales from anon, authenticated;
grant select, insert on public.aceptaciones_legales to authenticated;

-- ------------------------------------------------------------------ avisos

alter table public.perfiles
  add column hora_avisos smallint not null default 8 check (hora_avisos between 0 and 23),
  add column silencio_desde smallint check (silencio_desde between 0 and 23),
  add column silencio_hasta smallint check (silencio_hasta between 0 and 23),
  add column avisos_sin_montos boolean not null default false,
  add column recordatorio_diario boolean not null default true,
  add column borrar_desde timestamptz;
grant update (hora_avisos, silencio_desde, silencio_hasta, avisos_sin_montos, recordatorio_diario)
  on public.perfiles to authenticated;

create table public.avisos (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references public.espacios on delete cascade,
  tipo text not null check (tipo in (
    'factura_proxima', 'corte_tarjeta', 'pago_tarjeta', 'cuota_prestamo', 'cuota_san',
    'meta_riesgo', 'presupuesto_80', 'cargo_duplicado', 'recordatorio', 'por_confirmar',
    'certificado_vence', 'regalia'
  )),
  titulo text not null,
  cuerpo text not null,
  ruta text,
  -- Una clave por suceso: el mismo aviso no se crea dos veces.
  clave text not null,
  fecha date not null,
  leido_en timestamptz,
  enviado_en timestamptz,
  creado_en timestamptz not null default now(),
  unique (espacio_id, clave)
);
create index avisos_espacio on public.avisos (espacio_id, creado_en desc);
create index avisos_por_enviar on public.avisos (creado_en) where enviado_en is null;

create table public.preferencias_avisos (
  usuario_id uuid not null references auth.users on delete cascade,
  tipo text not null,
  activo boolean not null default true,
  push boolean not null default true,
  primary key (usuario_id, tipo)
);

create table public.dispositivos (
  usuario_id uuid not null references auth.users on delete cascade,
  token text not null check (char_length(token) between 10 and 300),
  plataforma text not null check (plataforma in ('ios', 'android', 'web')),
  actualizado_en timestamptz not null default now(),
  primary key (usuario_id, token)
);
create unique index dispositivos_token on public.dispositivos (token);

alter table public.avisos enable row level security;
alter table public.preferencias_avisos enable row level security;
alter table public.dispositivos enable row level security;

create policy miembros_leen on public.avisos for select to authenticated
  using (espacio_id in (select public.mis_espacios()));
create policy miembros_marcan on public.avisos for update to authenticated
  using (espacio_id in (select public.mis_espacios()))
  with check (espacio_id in (select public.mis_espacios()));
create policy propias on public.preferencias_avisos for all to authenticated
  using (usuario_id = (select auth.uid())) with check (usuario_id = (select auth.uid()));
create policy propios on public.dispositivos for all to authenticated
  using (usuario_id = (select auth.uid())) with check (usuario_id = (select auth.uid()));

revoke all on public.avisos, public.preferencias_avisos, public.dispositivos from anon, authenticated;
grant select on public.avisos to authenticated;
grant update (leido_en) on public.avisos to authenticated;
grant select, insert, update, delete on public.preferencias_avisos, public.dispositivos to authenticated;

-- Registra (o reasigna) el token de push de este dispositivo a la sesión actual.
create or replace function public.registrar_dispositivo(p_token text, p_plataforma text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.usuario_actual();
begin
  delete from public.dispositivos where token = p_token and usuario_id <> v_uid;
  insert into public.dispositivos (usuario_id, token, plataforma) values (v_uid, p_token, p_plataforma)
  on conflict (usuario_id, token) do update set actualizado_en = now(), plataforma = excluded.plataforma;
end;
$$;
revoke execute on function public.registrar_dispositivo(text, text) from public, anon;
grant execute on function public.registrar_dispositivo(text, text) to authenticated;

-- Evalúa los avisos de un espacio para su fecha local. Idempotente por `clave`.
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
begin
  select * into e from public.espacios where id = p_espacio;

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
        else 'Es el ' || to_char(ev.fecha, 'DD/MM') || '.' end,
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

-- Recordatorio diario de anotar: a las 20:00 locales si hoy no se anotó nada.
create or replace function public.recordatorio_espacio(p_espacio uuid) returns int
language plpgsql security definer set search_path = public as $$
declare
  hoy date := public.hoy_espacio(p_espacio);
  k int;
begin
  if exists (select 1 from public.movimientos where espacio_id = p_espacio and fecha = hoy
             and tipo <> 'apertura' and borrado_en is null) then
    return 0;
  end if;
  insert into public.avisos (espacio_id, tipo, titulo, cuerpo, ruta, clave, fecha)
  values (p_espacio, 'recordatorio', '¿Anotaste lo de hoy?', 'Toma menos de un minuto.', '/registrar',
    'recordatorio:' || hoy, hoy)
  on conflict (espacio_id, clave) do nothing;
  get diagnostics k = row_count;
  return k;
end;
$$;
revoke execute on function public.recordatorio_espacio(uuid) from public, anon, authenticated;
grant execute on function public.recordatorio_espacio(uuid) to service_role;

-- Corre cada hora: evalúa los espacios cuya hora local de avisos es ahora, aisla errores
-- por espacio y deja registro de cada ejecución.
create table public.ejecuciones (
  id bigint generated always as identity primary key,
  trabajo text not null,
  inicio timestamptz not null default now(),
  fin timestamptz,
  procesados int not null default 0,
  errores int not null default 0,
  detalle jsonb not null default '[]'
);
alter table public.ejecuciones enable row level security;
revoke all on public.ejecuciones from anon, authenticated;

create or replace function public.trabajo_avisos() returns void
language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
  r record;
  n int := 0;
  errs int := 0;
  det jsonb := '[]';
  hora int;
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
      hora := extract(hour from now() at time zone r.zona_horaria);
      if r.silencio_desde is not null and r.silencio_hasta is not null and (
           (r.silencio_desde <= r.silencio_hasta and hora >= r.silencio_desde and hora < r.silencio_hasta)
        or (r.silencio_desde > r.silencio_hasta and (hora >= r.silencio_desde or hora < r.silencio_hasta))) then
        continue;
      end if;
      if hora = r.hora_avisos then
        n := n + public.evaluar_avisos_espacio(r.id);
      end if;
      if hora = 20 and r.recordatorio then
        n := n + public.recordatorio_espacio(r.id);
      end if;
    exception when others then
      errs := errs + 1;
      det := det || jsonb_build_object('espacio', r.id, 'error', sqlerrm);
    end;
  end loop;
  update public.ejecuciones set fin = now(), procesados = n, errores = errs, detalle = det where id = v_id;
end;
$$;
revoke execute on function public.trabajo_avisos() from public, anon, authenticated;

-- Genera, para hoy local, los movimientos recurrentes "por confirmar".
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
  c public.cuentas;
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
              'categoria_id', r.categoria_id));
            n := n + 1;
          end if;
        end if;
        r.proxima_fecha := public.sumar_periodo(r.proxima_fecha, r.frecuencia, 1);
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
revoke execute on function public.trabajo_recurrentes() from public, anon, authenticated;

-- Limpieza diaria: papelera de más de 30 días, bitácora de más de 400 días, cuentas
-- cuyo borrado ya cumplió el periodo de gracia.
create or replace function public.trabajo_limpieza() returns void
language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
  n int := 0;
  k int;
  u record;
begin
  insert into public.ejecuciones (trabajo) values ('limpieza') returning id into v_id;
  delete from public.movimientos where borrado_en < now() - interval '30 days';
  get diagnostics k = row_count; n := n + k;
  delete from public.bitacora where creado_en < now() - interval '400 days';
  get diagnostics k = row_count; n := n + k;
  delete from public.avisos where creado_en < now() - interval '120 days';
  get diagnostics k = row_count; n := n + k;
  delete from public.ejecuciones where inicio < now() - interval '60 days';
  for u in select usuario_id from public.perfiles where borrar_desde is not null and borrar_desde < now() loop
    perform public._borrar_usuario(u.usuario_id);
    n := n + 1;
  end loop;
  update public.ejecuciones set fin = now(), procesados = n where id = v_id;
end;
$$;
revoke execute on function public.trabajo_limpieza() from public, anon, authenticated;

-- ------------------------------------------------------------------ privacidad

-- Borra de verdad: los espacios donde la persona es la única integrante y su usuario.
create or replace function public._borrar_usuario(p_usuario uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.espacios e
  where e.id in (select espacio_id from public.espacio_miembros where usuario_id = p_usuario)
    and (select count(*) from public.espacio_miembros m where m.espacio_id = e.id) = 1;
  delete from auth.users where id = p_usuario;
end;
$$;
revoke execute on function public._borrar_usuario(uuid) from public, anon, authenticated;

-- Pide borrar la cuenta. Hay 7 días para arrepentirse; después se borra todo.
create or replace function public.pedir_borrado() returns timestamptz
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.usuario_actual();
  v timestamptz := now() + interval '7 days';
begin
  update public.perfiles set borrar_desde = v where usuario_id = v_uid;
  return v;
end;
$$;
revoke execute on function public.pedir_borrado() from public, anon;
grant execute on function public.pedir_borrado() to authenticated;

create or replace function public.cancelar_borrado() returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.perfiles set borrar_desde = null where usuario_id = public.usuario_actual();
end;
$$;
revoke execute on function public.cancelar_borrado() from public, anon;
grant execute on function public.cancelar_borrado() to authenticated;

-- Todos los datos de la persona en un documento JSON.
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

-- ------------------------------------------------------------------ trabajos programados

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('koontar-recurrentes', '5 * * * *', 'select public.trabajo_recurrentes()');
    perform cron.schedule('koontar-avisos', '10 * * * *', 'select public.trabajo_avisos()');
    perform cron.schedule('koontar-limpieza', '15 7 * * *', 'select public.trabajo_limpieza()');
  end if;
end;
$$;


-- Un tipo de aviso apagado en las preferencias del dueño no se crea.
create or replace function public.tg_aviso_permitido() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1 from public.preferencias_avisos pa
    join public.espacio_miembros m on m.usuario_id = pa.usuario_id
    where m.espacio_id = new.espacio_id and m.rol = 'dueno' and pa.tipo = new.tipo and not pa.activo
  ) then
    return null;
  end if;
  return new;
end;
$$;
revoke execute on function public.tg_aviso_permitido() from public, anon, authenticated;
create trigger aviso_permitido before insert on public.avisos
  for each row execute function public.tg_aviso_permitido();
