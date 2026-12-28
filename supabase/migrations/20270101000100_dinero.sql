-- Koontar 2.0 · Dinero: categorías, cuentas, movimientos con partidas, tasas, etiquetas,
-- favoritos, recurrentes y cierres.
--
-- El libro: cada movimiento tiene una o dos partidas (cuenta, importe con signo en la
-- moneda de la cuenta, e importe convertido a la moneda base del espacio). El saldo de
-- una cuenta es la suma de sus partidas confirmadas: no hay saldo guardado que pueda
-- descuadrar. El saldo inicial es un movimiento de tipo "apertura".
--
-- La clasificación (qué categoría) vive aparte, en movimiento_categorias, con importe en
-- moneda base: un gasto normal tiene una fila; uno dividido, varias; el interés de un
-- pago de deuda es una fila en la categoría de sistema "Intereses".

-- ------------------------------------------------------------------ categorías

create table public.categorias (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references public.espacios on delete cascade,
  padre_id uuid,
  nombre text not null check (char_length(nombre) between 1 and 40),
  tipo text not null check (tipo in ('gasto', 'ingreso')),
  -- Vista sencilla del presupuesto: fijos, flexibles y ahorro.
  grupo text check (grupo in ('fijo', 'flexible', 'ahorro')),
  icono text not null default 'tag',
  orden smallint not null default 100,
  -- De sistema: no se borran ni se renombran (Intereses, Ajustes).
  sistema text check (sistema in ('intereses', 'ajuste', 'sin_categoria')),
  archivada_en timestamptz,
  creado_en timestamptz not null default now(),
  unique (espacio_id, id),
  foreign key (espacio_id, padre_id) references public.categorias (espacio_id, id) on delete cascade,
  check (tipo = 'gasto' or grupo is null)
);
create unique index categorias_nombre_unico on public.categorias
  (espacio_id, tipo, coalesce(padre_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(nombre))
  where archivada_en is null;
create unique index categorias_sistema_unica on public.categorias (espacio_id, sistema)
  where sistema is not null;

-- ------------------------------------------------------------------ cuentas

create table public.cuentas (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references public.espacios on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 40),
  tipo text not null check (tipo in (
    'efectivo', 'banco', 'ahorro', 'tarjeta', 'prestamo', 'certificado', 'inversion',
    'bien', 'otra_deuda', 'san'
  )),
  moneda text not null references public.monedas,
  institucion_id text references public.instituciones,
  principal boolean not null default false,
  -- Cuenta para el "disponible para gastar". Por defecto, efectivo y banco.
  disponible boolean not null default false,
  orden smallint not null default 100,
  -- Tarjeta de crédito
  limite_credito numeric(18, 2) check (limite_credito >= 0),
  dia_corte smallint check (dia_corte between 1 and 31),
  dia_pago smallint check (dia_pago between 1 and 31),
  pago_minimo_pct numeric(5, 2) check (pago_minimo_pct between 0 and 100),
  -- Préstamo, certificado, tarjeta: tasa anual nominal en porcentaje (24 = 24 %)
  tasa_anual numeric(7, 4) check (tasa_anual >= 0),
  -- Préstamo
  monto_original numeric(18, 2) check (monto_original > 0),
  plazo_meses smallint check (plazo_meses > 0),
  cuota numeric(18, 2) check (cuota > 0),
  fecha_inicio date,
  -- Préstamo informal con "rédito": porcentaje por periodo sobre el capital.
  informal boolean not null default false,
  redito_pct numeric(7, 4) check (redito_pct >= 0),
  -- Certificado financiero
  fecha_vencimiento date,
  retencion_pct numeric(5, 2) check (retencion_pct between 0 and 100),
  -- Bien con su préstamo asociado
  prestamo_id uuid,
  nota text check (char_length(nota) <= 500),
  archivada_en timestamptz,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (espacio_id, id),
  foreign key (espacio_id, prestamo_id) references public.cuentas (espacio_id, id) on delete set null (prestamo_id)
);
create index cuentas_espacio on public.cuentas (espacio_id) where archivada_en is null;
create unique index cuentas_una_principal on public.cuentas (espacio_id)
  where principal and archivada_en is null;

create trigger cuentas_actualizado before update on public.cuentas
  for each row execute function public.tg_actualizado();

-- Un pasivo resta del patrimonio; su saldo normal es negativo (lo que se debe).
create or replace function public.es_pasivo(p_tipo text) returns boolean
language sql immutable as $$
  select p_tipo in ('tarjeta', 'prestamo', 'otra_deuda');
$$;

-- ------------------------------------------------------------------ tasas de cambio

-- Cuántas unidades de moneda base vale 1 unidad de `moneda`, a partir de `fecha`.
create table public.tasas_cambio (
  espacio_id uuid not null references public.espacios on delete cascade,
  moneda text not null references public.monedas,
  fecha date not null,
  tasa numeric(18, 8) not null check (tasa > 0),
  creado_en timestamptz not null default now(),
  primary key (espacio_id, moneda, fecha)
);

-- ------------------------------------------------------------------ cierres

create table public.cierres (
  espacio_id uuid not null references public.espacios on delete cascade,
  periodo date not null check (extract(day from periodo) = 1),
  cerrado_por uuid references auth.users on delete set null,
  cerrado_en timestamptz not null default now(),
  reflexion jsonb not null default '{}',
  resumen jsonb not null default '{}',
  primary key (espacio_id, periodo)
);

create or replace function public.periodo_cerrado(p_espacio uuid, p_fecha date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.cierres
    where espacio_id = p_espacio and periodo = date_trunc('month', p_fecha)::date
  );
$$;
revoke execute on function public.periodo_cerrado(uuid, date) from public, anon;
grant execute on function public.periodo_cerrado(uuid, date) to authenticated, service_role;

-- ------------------------------------------------------------------ recurrentes

create table public.recurrentes (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references public.espacios on delete cascade,
  tipo text not null check (tipo in ('gasto', 'ingreso', 'transferencia', 'pago_deuda')),
  descripcion text not null check (char_length(descripcion) between 1 and 80),
  monto numeric(18, 2) not null check (monto > 0),
  cuenta_id uuid not null,
  cuenta_destino_id uuid,
  categoria_id uuid,
  frecuencia text not null check (frecuencia in ('semanal', 'quincenal', 'mensual', 'anual')),
  proxima_fecha date not null,
  hasta date,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  unique (espacio_id, id),
  foreign key (espacio_id, cuenta_id) references public.cuentas (espacio_id, id) on delete cascade,
  foreign key (espacio_id, cuenta_destino_id) references public.cuentas (espacio_id, id) on delete cascade,
  foreign key (espacio_id, categoria_id) references public.categorias (espacio_id, id) on delete set null (categoria_id)
);
create index recurrentes_proximas on public.recurrentes (proxima_fecha) where activo;

-- ------------------------------------------------------------------ movimientos

create table public.movimientos (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references public.espacios on delete cascade,
  tipo text not null check (tipo in (
    'gasto', 'ingreso', 'transferencia', 'pago_deuda', 'ajuste', 'apertura'
  )),
  fecha date not null,
  descripcion text check (char_length(descripcion) <= 80),
  comercio text check (char_length(comercio) <= 60),
  nota text check (char_length(nota) <= 500),
  -- Recurrentes llegan "por confirmar" y no cuentan hasta que la persona confirma.
  estado text not null default 'confirmado' check (estado in ('confirmado', 'por_confirmar')),
  recurrente_id uuid,
  -- Identificador de la petición: el mismo envío repetido (sin conexión, doble toque)
  -- devuelve el movimiento ya creado en vez de duplicarlo.
  solicitud_id uuid not null,
  creado_por uuid references auth.users on delete set null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  borrado_en timestamptz,
  unique (espacio_id, id),
  unique (espacio_id, solicitud_id),
  foreign key (espacio_id, recurrente_id) references public.recurrentes (espacio_id, id) on delete set null (recurrente_id)
);
create index movimientos_espacio_fecha on public.movimientos (espacio_id, fecha desc, creado_en desc)
  where borrado_en is null;
create index movimientos_papelera on public.movimientos (espacio_id, borrado_en)
  where borrado_en is not null;
create index movimientos_por_confirmar on public.movimientos (espacio_id, fecha)
  where estado = 'por_confirmar' and borrado_en is null;
create index movimientos_texto on public.movimientos
  using gin (to_tsvector('spanish', coalesce(descripcion, '') || ' ' || coalesce(comercio, '') || ' ' || coalesce(nota, '')));

create trigger movimientos_actualizado before update on public.movimientos
  for each row execute function public.tg_actualizado();

create table public.partidas (
  id bigint generated always as identity primary key,
  espacio_id uuid not null,
  movimiento_id uuid not null,
  cuenta_id uuid not null,
  importe numeric(18, 2) not null check (importe <> 0),
  importe_base numeric(18, 2) not null,
  tasa numeric(18, 8) not null default 1 check (tasa > 0),
  foreign key (espacio_id, movimiento_id) references public.movimientos (espacio_id, id) on delete cascade,
  foreign key (espacio_id, cuenta_id) references public.cuentas (espacio_id, id) on delete cascade
);
create index partidas_cuenta on public.partidas (cuenta_id) include (importe, importe_base);
create index partidas_movimiento on public.partidas (movimiento_id);
create index partidas_espacio on public.partidas (espacio_id);

create table public.movimiento_categorias (
  espacio_id uuid not null,
  movimiento_id uuid not null,
  categoria_id uuid not null,
  importe_base numeric(18, 2) not null check (importe_base > 0),
  primary key (movimiento_id, categoria_id),
  foreign key (espacio_id, movimiento_id) references public.movimientos (espacio_id, id) on delete cascade,
  foreign key (espacio_id, categoria_id) references public.categorias (espacio_id, id) on delete cascade
);
create index movimiento_categorias_categoria on public.movimiento_categorias (categoria_id);
create index movimiento_categorias_espacio on public.movimiento_categorias (espacio_id);

create table public.etiquetas (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references public.espacios on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 30),
  creado_en timestamptz not null default now(),
  unique (espacio_id, id)
);
create unique index etiquetas_nombre on public.etiquetas (espacio_id, lower(nombre));

create table public.movimiento_etiquetas (
  espacio_id uuid not null,
  movimiento_id uuid not null,
  etiqueta_id uuid not null,
  primary key (movimiento_id, etiqueta_id),
  foreign key (espacio_id, movimiento_id) references public.movimientos (espacio_id, id) on delete cascade,
  foreign key (espacio_id, etiqueta_id) references public.etiquetas (espacio_id, id) on delete cascade
);
create index movimiento_etiquetas_etiqueta on public.movimiento_etiquetas (etiqueta_id);

-- Favoritos: "Colmado", "Pasaje", "Recarga". Registrar en un toque.
create table public.favoritos (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references public.espacios on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 30),
  tipo text not null default 'gasto' check (tipo in ('gasto', 'ingreso')),
  monto numeric(18, 2) check (monto > 0),
  categoria_id uuid not null,
  cuenta_id uuid,
  orden smallint not null default 100,
  creado_en timestamptz not null default now(),
  foreign key (espacio_id, categoria_id) references public.categorias (espacio_id, id) on delete cascade,
  foreign key (espacio_id, cuenta_id) references public.cuentas (espacio_id, id) on delete set null (cuenta_id)
);

-- ------------------------------------------------------------------ acceso

alter table public.categorias enable row level security;
alter table public.cuentas enable row level security;
alter table public.tasas_cambio enable row level security;
alter table public.cierres enable row level security;
alter table public.recurrentes enable row level security;
alter table public.movimientos enable row level security;
alter table public.partidas enable row level security;
alter table public.movimiento_categorias enable row level security;
alter table public.etiquetas enable row level security;
alter table public.movimiento_etiquetas enable row level security;
alter table public.favoritos enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array[
    'categorias', 'cuentas', 'tasas_cambio', 'cierres', 'recurrentes', 'movimientos',
    'partidas', 'movimiento_categorias', 'etiquetas', 'movimiento_etiquetas', 'favoritos'
  ] loop
    execute format(
      'create policy miembros_leen on public.%I for select to authenticated
         using (espacio_id in (select public.mis_espacios()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  -- Tablas de configuración que la app edita directamente (sin dinero dentro).
  foreach t in array array['categorias', 'etiquetas', 'favoritos', 'recurrentes'] loop
    execute format(
      'create policy miembros_insertan on public.%I for insert to authenticated
         with check (espacio_id in (select public.mis_espacios()))', t);
    execute format(
      'create policy miembros_editan on public.%I for update to authenticated
         using (espacio_id in (select public.mis_espacios()))
         with check (espacio_id in (select public.mis_espacios()))', t);
    execute format('grant insert, update on public.%I to authenticated', t);
  end loop;
  foreach t in array array['etiquetas', 'favoritos', 'recurrentes'] loop
    execute format(
      'create policy miembros_borran on public.%I for delete to authenticated
         using (espacio_id in (select public.mis_espacios()))', t);
    execute format('grant delete on public.%I to authenticated', t);
  end loop;
end;
$$;

-- Las categorías de sistema no se tocan desde la app.
create or replace function public.tg_categoria_sistema() returns trigger
language plpgsql as $$
begin
  if old.sistema is not null and (
    new.nombre <> old.nombre or new.tipo <> old.tipo or new.archivada_en is not null
    or new.sistema is distinct from old.sistema
  ) then
    raise exception 'categoria_sistema' using errcode = '42501';
  end if;
  if new.sistema is distinct from old.sistema then
    raise exception 'categoria_sistema' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.tg_categoria_sistema() from public, anon, authenticated;
create trigger categorias_sistema before update on public.categorias
  for each row execute function public.tg_categoria_sistema();

-- La app solo crea categorías normales.
create or replace function public.tg_categoria_insert() returns trigger
language plpgsql as $$
begin
  if new.sistema is not null and current_user in ('authenticated', 'anon') then
    raise exception 'categoria_sistema' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.tg_categoria_insert() from public, anon, authenticated;
create trigger categorias_insert before insert on public.categorias
  for each row execute function public.tg_categoria_insert();

-- Cuentas: la app edita los datos descriptivos; crear y archivar pasan por funciones.
create policy miembros_editan on public.cuentas for update to authenticated
  using (espacio_id in (select public.mis_espacios()))
  with check (espacio_id in (select public.mis_espacios()));
grant update (
  nombre, institucion_id, disponible, orden, limite_credito, dia_corte, dia_pago,
  pago_minimo_pct, tasa_anual, monto_original, plazo_meses, cuota, fecha_inicio, informal,
  redito_pct, fecha_vencimiento, retencion_pct, prestamo_id, nota
) on public.cuentas to authenticated;
