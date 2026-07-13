-- Fase 3 — Núcleo / Espacios
-- Ref: documento-maestro-diseno.md 5.2.6, 7.3.2. El "espacio/hogar" existe desde
-- el día uno aunque el MVP tenga un usuario por espacio (modo familiar sin rediseño).
--
-- Nota de secuencia: espacios.moneda_base_id se declara aquí sin FK (la tabla
-- `monedas` se crea en 0003_catalogos_globales.sql); la restricción de llave
-- foránea se agrega al final de 0003 una vez que `monedas` existe.

create table espacios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  moneda_base_id uuid, -- FK añadida en 0003 tras crear `monedas`
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table espacio_miembros (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  usuario_id uuid not null references auth.users(id),
  rol rol_miembro not null default 'propietario',
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (espacio_id, usuario_id)
);

create index idx_espacio_miembros_usuario on espacio_miembros(usuario_id) where estado = 'activo';

-- Función base de RLS: espacios activos a los que pertenece el usuario autenticado.
-- security definer para poder leer espacio_miembros sin quedar atrapada en su
-- propia política (evita recursión de RLS).
--
-- Decisión de modelado: retorna uuid[] (un array), no `setof uuid`. Postgres
-- prohíbe funciones de conjunto (set-returning) dentro de expresiones de
-- política RLS ("set-returning functions are not allowed in policy
-- expressions") — con `any(array)` en vez de `any(setof)` el patrón
-- `espacio_id = any (fn_espacios_usuario_actual())`, usado en todas las
-- políticas de este esquema, sigue funcionando igual sin tocar cada policy.
create or replace function fn_espacios_usuario_actual()
returns uuid[]
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(array_agg(espacio_id), '{}')
  from espacio_miembros
  where usuario_id = auth.uid()
    and estado = 'activo'
$$;

-- Trigger genérico de updated_at, reutilizado por todas las migraciones siguientes.
create or replace function fn_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_espacios_updated_at
  before update on espacios
  for each row execute function fn_set_updated_at();

create trigger trg_espacio_miembros_updated_at
  before update on espacio_miembros
  for each row execute function fn_set_updated_at();

-- Alta automática: al registrarse un usuario en Supabase Auth, se crea su
-- espacio propio + membresía de propietario. `monedas` aún no existe en esta
-- migración, pero la función solo se EJECUTA en producción (tras 0017_seed_data),
-- momento en el que 'DOP' ya está sembrada — plpgsql no valida existencia de
-- tablas referenciadas al crear la función, solo al ejecutarla.
create or replace function fn_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_espacio_id uuid;
  v_moneda_base_id uuid;
begin
  select id into v_moneda_base_id from monedas where codigo_iso = 'DOP' and estado = 'activo' limit 1;

  insert into espacios (nombre, moneda_base_id)
  values (coalesce(new.raw_user_meta_data->>'nombre_espacio', 'Mi espacio'), v_moneda_base_id)
  returning id into v_espacio_id;

  insert into espacio_miembros (espacio_id, usuario_id, rol)
  values (v_espacio_id, new.id, 'propietario');

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function fn_handle_new_user();

-- RLS
alter table espacios enable row level security;
alter table espacio_miembros enable row level security;

-- espacios: el patrón select/insert/update uniforme. En la práctica el INSERT
-- inicial de un espacio ocurre vía fn_handle_new_user() (security definer, no
-- pasa por RLS) porque un espacio recién creado aún no tiene miembros que lo
-- autoricen — el bootstrap no puede resolverse con una policy pura de cliente.
create policy espacios_select on espacios for select
  using (id = any (fn_espacios_usuario_actual()));

create policy espacios_insert on espacios for insert
  with check (id = any (fn_espacios_usuario_actual()));

create policy espacios_update on espacios for update
  using (id = any (fn_espacios_usuario_actual()))
  with check (id = any (fn_espacios_usuario_actual()));

-- espacio_miembros: policy especial (no usa fn_espacios_usuario_actual, que
-- depende de esta misma tabla). Cada usuario ve solo su propia fila de
-- membresía — no la de otros miembros del mismo espacio todavía (el modo
-- familiar definirá qué es visible entre miembros cuando se construya).
create policy espacio_miembros_select on espacio_miembros for select
  using (usuario_id = auth.uid());

create policy espacio_miembros_insert on espacio_miembros for insert
  with check (usuario_id = auth.uid());

create policy espacio_miembros_update on espacio_miembros for update
  using (usuario_id = auth.uid())
  with check (usuario_id = auth.uid());
