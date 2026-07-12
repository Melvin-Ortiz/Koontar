-- Fase 3 — Catálogos globales (referencia compartida, sin espacio_id)
-- Ref: documento-maestro-diseno.md 1 (cero números mágicos), 5.2.7, 5.9.1, 5.11.
--
-- Decisión de modelado: estas tablas son catálogos de referencia, no datos de
-- usuario — no llevan espacio_id. Solo se editan por migración/seed o por un
-- futuro panel de administración; el cliente autenticado únicamente lee.

create table monedas (
  id uuid primary key default gen_random_uuid(),
  codigo_iso char(3) not null unique,
  nombre text not null,
  simbolo text not null,
  decimales smallint not null default 2,
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table bancos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  pais_iso char(2) not null default 'DO',
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5.2.1–5.2.7 — categorías por defecto que cada espacio clona al crearse.
create table categoria_plantilla (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  tipo tipo_categoria not null,
  macro_categoria macro_categoria, -- null para categorías de tipo ingreso
  categoria_padre_id uuid references categoria_plantilla(id),
  icono text,
  color text,
  orden int not null default 0,
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5.2.7 — 50/30/20, 70/20/10, 80/20 y variantes personalizadas por espacio.
-- espacio_id null = plantilla global (seed); no-null = clon/copia editable del usuario.
create table plantillas_porcentuales (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  espacio_id uuid references espacios(id),
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table plantilla_porcentual_lineas (
  id uuid primary key default gen_random_uuid(),
  plantilla_id uuid not null references plantillas_porcentuales(id),
  macro_categoria macro_categoria not null,
  porcentaje numeric(5,2) not null check (porcentaje >= 0 and porcentaje <= 100),
  orden int not null default 0,
  estado estado_registro not null default 'activo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (plantilla_id, macro_categoria)
);

-- 5.9.4 — escala cualitativa de riesgo por clase de activo (no estadística).
-- PK = el propio enum: es un catálogo cerrado de 7 filas, no crece por usuario,
-- por eso se omite el trío fecha_estado/motivo_estado que sí llevan los
-- catálogos editables de esta migración.
create table clase_activo_riesgo (
  clase clase_activo primary key,
  riesgo_default smallint not null check (riesgo_default between 1 and 5),
  descripcion text,
  estado estado_registro not null default 'activo',
  updated_at timestamptz not null default now()
);

-- 5.11 — catálogo de KPIs: fórmula + umbrales + peso, todo editable por espacio
-- (override en kpi_parametros_espacio, 0004). codigo es la llave natural.
create table kpi_catalogo (
  codigo text primary key,
  nombre text not null,
  formula_ref text not null,
  unidad text not null, -- '%', 'meses', 'ratio', 'RD$' — las unidades de umbral varían por KPI
  es_estrella_mvp boolean not null default false,
  direccion_semaforo direccion_semaforo not null,
  umbral_rojo_default numeric(12,4),
  umbral_amarillo_default numeric(12,4),
  peso_default numeric(5,2), -- listo para el score de salud (Fase 2); no se usa aún
  orden int not null default 0,
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 1. Visión — backbone de "cero números mágicos": todo umbral/tasa/plazo del
-- documento vive aquí con su default, editable vía parametros_espacio (0004).
create table parametros_catalogo (
  clave text primary key, -- ej. 'gasto.umbral_hormiga', 'tarjeta.utilizacion.verde'
  etiqueta text not null,
  descripcion text,
  tipo_dato tipo_dato_parametro not null,
  valor_default jsonb not null,
  modulo text not null, -- 'gastos', 'presupuesto', 'tarjetas', 'fondo_emergencia', 'alertas'...
  unidad text,
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Ahora que `monedas` existe, se cierra la FK que 0002_nucleo_espacios.sql dejó abierta.
alter table espacios
  add constraint espacios_moneda_base_id_fkey foreign key (moneda_base_id) references monedas(id);

-- updated_at triggers
create trigger trg_monedas_updated_at before update on monedas for each row execute function fn_set_updated_at();
create trigger trg_bancos_updated_at before update on bancos for each row execute function fn_set_updated_at();
create trigger trg_categoria_plantilla_updated_at before update on categoria_plantilla for each row execute function fn_set_updated_at();
create trigger trg_plantillas_porcentuales_updated_at before update on plantillas_porcentuales for each row execute function fn_set_updated_at();
create trigger trg_plantilla_porcentual_lineas_updated_at before update on plantilla_porcentual_lineas for each row execute function fn_set_updated_at();
create trigger trg_clase_activo_riesgo_updated_at before update on clase_activo_riesgo for each row execute function fn_set_updated_at();
create trigger trg_kpi_catalogo_updated_at before update on kpi_catalogo for each row execute function fn_set_updated_at();
create trigger trg_parametros_catalogo_updated_at before update on parametros_catalogo for each row execute function fn_set_updated_at();

-- RLS: catálogos globales — lectura abierta a cualquier usuario autenticado,
-- sin policy de insert/update/delete para el cliente (se administran por
-- migración/seed o, a futuro, por un panel de administración con service_role).
alter table monedas enable row level security;
create policy monedas_select on monedas for select to authenticated using (true);

alter table bancos enable row level security;
create policy bancos_select on bancos for select to authenticated using (true);

alter table categoria_plantilla enable row level security;
create policy categoria_plantilla_select on categoria_plantilla for select to authenticated using (true);

alter table clase_activo_riesgo enable row level security;
create policy clase_activo_riesgo_select on clase_activo_riesgo for select to authenticated using (true);

alter table kpi_catalogo enable row level security;
create policy kpi_catalogo_select on kpi_catalogo for select to authenticated using (true);

alter table parametros_catalogo enable row level security;
create policy parametros_catalogo_select on parametros_catalogo for select to authenticated using (true);

-- plantillas_porcentuales: global (espacio_id null, solo lectura) o clon
-- editable del propio espacio.
alter table plantillas_porcentuales enable row level security;
create policy plantillas_porcentuales_select on plantillas_porcentuales for select
  using (espacio_id is null or espacio_id = any (fn_espacios_usuario_actual()));
create policy plantillas_porcentuales_insert on plantillas_porcentuales for insert
  with check (espacio_id is not null and espacio_id = any (fn_espacios_usuario_actual()));
create policy plantillas_porcentuales_update on plantillas_porcentuales for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));

alter table plantilla_porcentual_lineas enable row level security;
create policy plantilla_porcentual_lineas_select on plantilla_porcentual_lineas for select
  using (exists (
    select 1 from plantillas_porcentuales p
    where p.id = plantilla_id
      and (p.espacio_id is null or p.espacio_id = any (fn_espacios_usuario_actual()))
  ));
create policy plantilla_porcentual_lineas_insert on plantilla_porcentual_lineas for insert
  with check (exists (
    select 1 from plantillas_porcentuales p
    where p.id = plantilla_id and p.espacio_id = any (fn_espacios_usuario_actual())
  ));
create policy plantilla_porcentual_lineas_update on plantilla_porcentual_lineas for update
  using (exists (
    select 1 from plantillas_porcentuales p
    where p.id = plantilla_id and p.espacio_id = any (fn_espacios_usuario_actual())
  ))
  with check (exists (
    select 1 from plantillas_porcentuales p
    where p.id = plantilla_id and p.espacio_id = any (fn_espacios_usuario_actual())
  ));
