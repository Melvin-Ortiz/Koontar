-- Koontar 2.0 · Plan: presupuesto por periodo, metas con dinero apartado, SAN y valoraciones.

-- ------------------------------------------------------------------ presupuesto

-- Lo planificado por categoría y mes. Planificar nunca mueve dinero.
create table public.presupuestos (
  espacio_id uuid not null references public.espacios on delete cascade,
  periodo date not null check (extract(day from periodo) = 1),
  categoria_id uuid not null,
  monto numeric(18, 2) not null check (monto >= 0),
  -- Lo que sobra o falta pasa al mes siguiente en esta categoría.
  arrastre boolean not null default false,
  primary key (espacio_id, periodo, categoria_id),
  foreign key (espacio_id, categoria_id) references public.categorias (espacio_id, id) on delete cascade
);

-- El plan del mes en la vista sencilla: cuánto entra y cómo se reparte.
create table public.planes (
  espacio_id uuid not null references public.espacios on delete cascade,
  periodo date not null check (extract(day from periodo) = 1),
  ingreso_esperado numeric(18, 2) check (ingreso_esperado >= 0),
  -- Reparto propuesto al cobrar, en porcentajes: {"fijos":50,"flexibles":30,"metas":20}
  reparto jsonb not null default '{"fijos": 50, "flexibles": 30, "metas": 20}',
  primary key (espacio_id, periodo)
);

alter table public.espacios add column salario_mensual numeric(18, 2) check (salario_mensual >= 0);
grant update (salario_mensual) on public.espacios to authenticated;

-- ------------------------------------------------------------------ metas

create table public.metas (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references public.espacios on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 40),
  -- emergencia: el fondo guiado; anual: marbete, seguro, colegio, regalos de diciembre.
  tipo text not null default 'general' check (tipo in ('general', 'emergencia', 'anual')),
  objetivo numeric(18, 2) not null check (objetivo > 0),
  fecha_objetivo date,
  -- Dónde está el dinero apartado. Sin cuenta, se aparta del disponible.
  cuenta_id uuid,
  icono text not null default 'target',
  destacada boolean not null default false,
  orden smallint not null default 100,
  completada_en timestamptz,
  archivada_en timestamptz,
  creado_en timestamptz not null default now(),
  unique (espacio_id, id),
  foreign key (espacio_id, cuenta_id) references public.cuentas (espacio_id, id) on delete set null (cuenta_id)
);
create index metas_espacio on public.metas (espacio_id) where archivada_en is null;

create table public.meta_aportes (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null,
  meta_id uuid not null,
  fecha date not null,
  monto numeric(18, 2) not null check (monto <> 0),
  nota text check (char_length(nota) <= 200),
  solicitud_id uuid not null,
  creado_por uuid references auth.users on delete set null,
  creado_en timestamptz not null default now(),
  unique (espacio_id, solicitud_id),
  foreign key (espacio_id, meta_id) references public.metas (espacio_id, id) on delete cascade
);
create index meta_aportes_meta on public.meta_aportes (meta_id);

create or replace function public.apartado_meta(p_meta uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(monto), 0) from public.meta_aportes where meta_id = p_meta;
$$;
revoke execute on function public.apartado_meta(uuid) from public, anon;
grant execute on function public.apartado_meta(uuid) to authenticated, service_role;

-- Aparta (monto positivo) o retira (negativo) dinero de una meta.
create or replace function public.mover_meta(p_meta uuid, p_monto text, p_solicitud uuid default null,
  p_fecha date default null, p_nota text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  m public.metas;
  v numeric;
  v_uid uuid;
  v_actual numeric;
begin
  select * into m from public.metas where id = p_meta;
  if m.id is null or m.archivada_en is not null then
    raise exception 'meta_invalida' using errcode = '22023';
  end if;
  v_uid := public.exigir_miembro(m.espacio_id);
  v := public._monto(p_monto, 'monto', true);
  v_actual := public.apartado_meta(p_meta);
  if v_actual + v < 0 then
    raise exception 'retiro_mayor_que_apartado' using errcode = '22023';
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
revoke execute on function public.mover_meta(uuid, text, uuid, date, text) from public, anon;
grant execute on function public.mover_meta(uuid, text, uuid, date, text) to authenticated;

-- Pasa dinero apartado de una meta a otra en una sola transacción: o se mueven las dos
-- partes o ninguna. Idempotente por solicitud (la salida usa la solicitud y la entrada
-- una derivada de ella).
create or replace function public.mover_entre_metas(p_desde uuid, p_hacia uuid, p_monto text,
  p_solicitud uuid, p_fecha date default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  a public.metas;
  b public.metas;
  v numeric;
begin
  select * into a from public.metas where id = p_desde;
  select * into b from public.metas where id = p_hacia;
  if a.id is null or b.id is null or a.espacio_id <> b.espacio_id or a.id = b.id then
    raise exception 'meta_invalida' using errcode = '22023';
  end if;
  perform public.exigir_miembro(a.espacio_id);
  v := public._monto(p_monto, 'monto');
  if v <= 0 then
    raise exception 'monto_invalido' using errcode = '22023';
  end if;
  perform public.mover_meta(p_desde, (-v)::text, p_solicitud, p_fecha, 'A ' || b.nombre);
  perform public.mover_meta(p_hacia, v::text,
    md5(p_solicitud::text || ':entrada')::uuid, p_fecha, 'De ' || a.nombre);
end;
$$;
revoke execute on function public.mover_entre_metas(uuid, uuid, text, uuid, date) from public, anon;
grant execute on function public.mover_entre_metas(uuid, uuid, text, uuid, date) to authenticated;

-- ------------------------------------------------------------------ SAN

-- Un SAN vive en una cuenta propia de tipo "san": cada cuota pagada la sube (ahorro) y
-- recibir el turno la baja de golpe (lo que queda por pagar es deuda). Así el SAN es
-- ahorro antes del turno y deuda después, sin reglas especiales.
create table public.sanes (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references public.espacios on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 40),
  cuota numeric(18, 2) not null check (cuota > 0),
  frecuencia text not null check (frecuencia in ('semanal', 'quincenal', 'mensual')),
  fecha_inicio date not null,
  participantes smallint not null check (participantes between 2 and 60),
  mi_turno smallint check (mi_turno >= 1),
  organizo boolean not null default false,
  cuenta_id uuid not null,
  recibido_en date,
  terminado_en timestamptz,
  creado_en timestamptz not null default now(),
  unique (espacio_id, id),
  check (mi_turno is null or mi_turno <= participantes),
  foreign key (espacio_id, cuenta_id) references public.cuentas (espacio_id, id) on delete cascade
);

create table public.san_participantes (
  espacio_id uuid not null,
  san_id uuid not null,
  turno smallint not null check (turno >= 1),
  nombre text not null check (char_length(nombre) between 1 and 40),
  telefono text check (char_length(telefono) <= 20),
  primary key (san_id, turno),
  foreign key (espacio_id, san_id) references public.sanes (espacio_id, id) on delete cascade
);

-- Qué cuota de qué ronda pagó cada turno. Las mías llevan su movimiento.
create table public.san_pagos (
  espacio_id uuid not null,
  san_id uuid not null,
  ronda smallint not null check (ronda >= 1),
  turno smallint not null check (turno >= 1),
  pagado_en date not null,
  movimiento_id uuid,
  primary key (san_id, ronda, turno),
  foreign key (espacio_id, san_id) references public.sanes (espacio_id, id) on delete cascade,
  foreign key (espacio_id, movimiento_id) references public.movimientos (espacio_id, id) on delete set null (movimiento_id)
);

-- p: espacio_id, nombre, cuota, frecuencia, fecha_inicio, participantes, mi_turno,
--    organizo, nombres [texto por turno]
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
    'espacio_id', v_espacio, 'nombre', 'SAN ' || btrim(p ->> 'nombre'), 'tipo', 'san',
    'disponible', false
  ));
  insert into public.sanes (espacio_id, nombre, cuota, frecuencia, fecha_inicio, participantes,
    mi_turno, organizo, cuenta_id)
  values (v_espacio, btrim(p ->> 'nombre'), (p ->> 'cuota')::numeric, p ->> 'frecuencia',
    (p ->> 'fecha_inicio')::date, (p ->> 'participantes')::smallint,
    nullif(p ->> 'mi_turno', '')::smallint, coalesce((p ->> 'organizo')::boolean, false), v_cuenta)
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
revoke execute on function public.crear_san(jsonb) from public, anon;
grant execute on function public.crear_san(jsonb) to authenticated;

-- Pago mi cuota de una ronda desde una cuenta.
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
  if p_ronda < 1 or p_ronda > s.participantes then
    raise exception 'ronda_invalida' using errcode = '22023';
  end if;
  if exists (select 1 from public.san_pagos where san_id = p_san and ronda = p_ronda and turno = s.mi_turno) then
    raise exception 'cuota_ya_pagada' using errcode = '22023';
  end if;
  v_fecha := coalesce(p_fecha, public.hoy_espacio(s.espacio_id));
  v_mov := public.registrar_movimiento(jsonb_build_object(
    'espacio_id', s.espacio_id, 'tipo', 'transferencia', 'fecha', v_fecha,
    'descripcion', 'Cuota ' || p_ronda || ' de SAN ' || s.nombre,
    'cuenta_id', p_cuenta, 'cuenta_destino_id', s.cuenta_id, 'monto', s.cuota::text,
    'solicitud_id', coalesce(p_solicitud, gen_random_uuid())
  ));
  insert into public.san_pagos (espacio_id, san_id, ronda, turno, pagado_en, movimiento_id)
  values (s.espacio_id, p_san, p_ronda, s.mi_turno, v_fecha, v_mov);
  return v_mov;
end;
$$;
revoke execute on function public.pagar_cuota_san(uuid, smallint, uuid, date, uuid) from public, anon;
grant execute on function public.pagar_cuota_san(uuid, smallint, uuid, date, uuid) to authenticated;

-- Recibo el SAN (mi turno): entra la cuota por participante a una cuenta.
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
    'descripcion', 'Recibí el SAN ' || s.nombre,
    'cuenta_id', s.cuenta_id, 'cuenta_destino_id', p_cuenta,
    'monto', (s.cuota * s.participantes)::text
  ));
  update public.sanes set recibido_en = v_fecha where id = p_san;
  return v_mov;
end;
$$;
revoke execute on function public.recibir_san(uuid, uuid, date) from public, anon;
grant execute on function public.recibir_san(uuid, uuid, date) to authenticated;

-- Quien organiza marca o desmarca el pago de otro participante (sin mover dinero propio).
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
  if p_turno < 1 or p_turno > s.participantes or p_ronda < 1 or p_ronda > s.participantes then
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
revoke execute on function public.marcar_pago_san(uuid, smallint, smallint, boolean) from public, anon;
grant execute on function public.marcar_pago_san(uuid, smallint, smallint, boolean) to authenticated;

-- ------------------------------------------------------------------ valoraciones

-- Valor de mercado de una inversión, un bien o un certificado a una fecha. El patrimonio
-- usa la última valoración; sin valoración, el saldo del libro (lo invertido).
create table public.valoraciones (
  espacio_id uuid not null,
  cuenta_id uuid not null,
  fecha date not null,
  valor numeric(18, 2) not null check (valor >= 0),
  primary key (cuenta_id, fecha),
  foreign key (espacio_id, cuenta_id) references public.cuentas (espacio_id, id) on delete cascade
);

-- ------------------------------------------------------------------ acceso

alter table public.presupuestos enable row level security;
alter table public.planes enable row level security;
alter table public.metas enable row level security;
alter table public.meta_aportes enable row level security;
alter table public.sanes enable row level security;
alter table public.san_participantes enable row level security;
alter table public.san_pagos enable row level security;
alter table public.valoraciones enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array[
    'presupuestos', 'planes', 'metas', 'meta_aportes', 'sanes', 'san_participantes',
    'san_pagos', 'valoraciones'
  ] loop
    execute format(
      'create policy miembros_leen on public.%I for select to authenticated
         using (espacio_id in (select public.mis_espacios()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  foreach t in array array['presupuestos', 'planes', 'metas', 'san_participantes', 'valoraciones'] loop
    execute format(
      'create policy miembros_insertan on public.%I for insert to authenticated
         with check (espacio_id in (select public.mis_espacios()))', t);
    execute format(
      'create policy miembros_editan on public.%I for update to authenticated
         using (espacio_id in (select public.mis_espacios()))
         with check (espacio_id in (select public.mis_espacios()))', t);
    execute format(
      'create policy miembros_borran on public.%I for delete to authenticated
         using (espacio_id in (select public.mis_espacios()))', t);
    execute format('grant insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$$;

-- Los SAN se editan por nombre y estado; cuota y participantes son de creación.
create policy miembros_editan on public.sanes for update to authenticated
  using (espacio_id in (select public.mis_espacios()))
  with check (espacio_id in (select public.mis_espacios()));
grant update (nombre, terminado_en) on public.sanes to authenticated;

-- Copia lo planificado de un mes a otro (sin pisar lo que ya exista en el destino).
create or replace function public.copiar_presupuesto(p_espacio uuid, p_desde date, p_hacia date)
returns int
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  perform public.exigir_miembro(p_espacio);
  insert into public.presupuestos (espacio_id, periodo, categoria_id, monto, arrastre)
  select espacio_id, date_trunc('month', p_hacia)::date, categoria_id, monto, arrastre
  from public.presupuestos
  where espacio_id = p_espacio and periodo = date_trunc('month', p_desde)::date
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.copiar_presupuesto(uuid, date, date) from public, anon;
grant execute on function public.copiar_presupuesto(uuid, date, date) to authenticated;
