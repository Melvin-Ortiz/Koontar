-- Fase 3 — Catálogos por espacio (dato de usuario, con espacio_id + RLS)
-- Ref: documento-maestro-diseno.md 5.2.1–5.2.7 (categorías), 1 y 5.7/5.5.4
-- (parámetros editables por espacio, "cero números mágicos").

create table categorias (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  nombre text not null,
  tipo tipo_categoria not null,
  macro_categoria macro_categoria,
  categoria_padre_id uuid references categorias(id),
  plantilla_origen_id uuid references categoria_plantilla(id),
  icono text,
  color text,
  orden int not null default 0,
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_categorias_espacio on categorias(espacio_id) where estado = 'activo';

-- Override por espacio de un parámetro del catálogo global. Si no hay fila
-- activa aquí, aplica parametros_catalogo.valor_default.
create table parametros_espacio (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  parametro_clave text not null references parametros_catalogo(clave),
  valor jsonb not null,
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index uq_parametros_espacio_activo
  on parametros_espacio(espacio_id, parametro_clave)
  where estado = 'activo';

-- Override por espacio de umbrales/peso de un KPI del catálogo global.
create table kpi_parametros_espacio (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  kpi_codigo text not null references kpi_catalogo(codigo),
  umbral_rojo numeric(12,4),
  umbral_amarillo numeric(12,4),
  peso numeric(5,2),
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index uq_kpi_parametros_espacio_activo
  on kpi_parametros_espacio(espacio_id, kpi_codigo)
  where estado = 'activo';

create trigger trg_categorias_updated_at before update on categorias for each row execute function fn_set_updated_at();
create trigger trg_parametros_espacio_updated_at before update on parametros_espacio for each row execute function fn_set_updated_at();
create trigger trg_kpi_parametros_espacio_updated_at before update on kpi_parametros_espacio for each row execute function fn_set_updated_at();

-- RLS: patrón uniforme espacio_id (ver 0002 para el comentario completo del patrón).
alter table categorias enable row level security;
create policy categorias_select on categorias for select using (espacio_id = any (fn_espacios_usuario_actual()));
create policy categorias_insert on categorias for insert with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy categorias_update on categorias for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));

alter table parametros_espacio enable row level security;
create policy parametros_espacio_select on parametros_espacio for select using (espacio_id = any (fn_espacios_usuario_actual()));
create policy parametros_espacio_insert on parametros_espacio for insert with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy parametros_espacio_update on parametros_espacio for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));

alter table kpi_parametros_espacio enable row level security;
create policy kpi_parametros_espacio_select on kpi_parametros_espacio for select using (espacio_id = any (fn_espacios_usuario_actual()));
create policy kpi_parametros_espacio_insert on kpi_parametros_espacio for insert with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy kpi_parametros_espacio_update on kpi_parametros_espacio for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));
