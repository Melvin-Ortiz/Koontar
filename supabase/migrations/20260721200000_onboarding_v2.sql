-- Migration: Onboarding v2.0 schema updates
-- Ref: implementation_plan_onboarding_v2.md (Sección 7)

-- 1. Agregar columnas de configuración regional y onboarding a la tabla `espacios`
alter table espacios
  add column if not exists country_code char(2) not null default 'DO',
  add column if not exists country_name text not null default 'República Dominicana',
  add column if not exists locale text not null default 'es-DO',
  add column if not exists timezone text not null default 'America/Santo_Domingo',
  add column if not exists currency_code char(3) not null default 'DOP',
  add column if not exists currency_symbol text not null default 'RD$',
  add column if not exists currency_decimals smallint not null default 2,
  add column if not exists date_format text not null default 'DD/MM/YYYY',
  add column if not exists number_format text not null default '1.000,00',
  add column if not exists decimal_separator char(1) not null default ',',
  add column if not exists thousands_separator char(1) not null default '.',
  add column if not exists banks_catalog_region char(2) not null default 'DO',
  add column if not exists income_frequency text not null default 'biweekly',
  add column if not exists forecast_cycle text not null default 'biweekly',
  add column if not exists calendar_template_id uuid,
  add column if not exists onboarding_chapter text not null default 'I',
  add column if not exists onboarding_screen text not null default 'welcome',
  add column if not exists onboarding_completed boolean not null default false,
  add column if not exists onboarding_completed_at timestamptz,
  add column if not exists first_action_completed boolean not null default false,
  add column if not exists first_action_date timestamptz,
  add column if not exists first_action_type text;

-- 2. Crear tabla `onboarding_progress` (persistencia de reanudación)
create table if not exists onboarding_progress (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id) on delete cascade,
  current_chapter text not null default 'I',
  current_screen text not null default 'welcome',
  completion_pct smallint not null default 0,
  completed_screens text[] not null default '{}',
  temporary_answers jsonb not null default '{}'::jsonb,
  finished boolean not null default false,
  last_updated timestamptz default now()
);

create unique index if not exists uq_onboarding_progress_espacio on onboarding_progress(espacio_id);

alter table onboarding_progress enable row level security;
create policy onboarding_progress_select on onboarding_progress for select
  using (espacio_id = any (fn_espacios_usuario_actual()));
create policy onboarding_progress_insert on onboarding_progress for insert
  with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy onboarding_progress_update on onboarding_progress for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));

-- 3. Crear tabla `bancos_catalogo`
create table if not exists bancos_catalogo (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null,
  nombre text not null,
  nombre_corto text,
  tipo text not null default 'banco',
  activo boolean not null default true,
  orden integer not null default 0,
  created_at timestamptz default now()
);

alter table bancos_catalogo enable row level security;
create policy bancos_catalogo_select on bancos_catalogo for select to authenticated using (true);

-- Seed de bancos para República Dominicana (DO), USA (US), PR, España (ES)
insert into bancos_catalogo (country_code, nombre, nombre_corto, tipo, orden) values
  ('DO', 'Banco Popular Dominicano', 'Popular', 'banco', 1),
  ('DO', 'Banreservas (Banco de Reservas)', 'Banreservas', 'banco', 2),
  ('DO', 'Banco BHD', 'BHD', 'banco', 3),
  ('DO', 'Scotiabank República Dominicana', 'Scotiabank', 'banco', 4),
  ('DO', 'Asociación Popular de Ahorros y Préstamos', 'APAP', 'cooperativa', 5),
  ('DO', 'Banco Santa Cruz', 'Santa Cruz', 'banco', 6),
  ('DO', 'Asociación La Nacional de Ahorros y Préstamos', 'La Nacional', 'cooperativa', 7),
  ('DO', 'Banco Promerica', 'Promerica', 'banco', 8),
  ('DO', 'Banco Caribe', 'Caribe', 'banco', 9),
  ('DO', 'Bancamérica', 'Bancamérica', 'banco', 10),
  ('DO', 'Tpago / M-Wallet', 'Tpago', 'wallet', 11),
  ('DO', 'Azul BHD', 'Azul', 'wallet', 12),
  ('US', 'JPMorgan Chase', 'Chase', 'banco', 1),
  ('US', 'Bank of America', 'BoA', 'banco', 2),
  ('US', 'Wells Fargo', 'Wells Fargo', 'banco', 3),
  ('US', 'Citibank', 'Citi', 'banco', 4),
  ('US', 'PayPal', 'PayPal', 'wallet', 5),
  ('US', 'Wise', 'Wise', 'wallet', 6),
  ('ES', 'BBVA España', 'BBVA', 'banco', 1),
  ('ES', 'Banco Santander', 'Santander', 'banco', 2),
  ('ES', 'CaixaBank', 'CaixaBank', 'banco', 3),
  ('PR', 'Banco Popular de Puerto Rico', 'BPPR', 'banco', 1),
  ('PR', 'FirstBank Puerto Rico', 'FirstBank', 'banco', 2)
on conflict do nothing;

-- 4. Tabla `recomendaciones`
create table if not exists recomendaciones (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id) on delete cascade,
  rule_id text not null,
  rule_version text not null default '1.0',
  category text not null,
  priority integer not null default 1,
  reason_template text not null,
  variables jsonb not null default '{}'::jsonb,
  reason_rendered text,
  status text not null default 'pending',
  shown_at timestamptz,
  accepted_at timestamptz,
  modified_at timestamptz,
  dismissed_at timestamptz,
  dismissed_until timestamptz,
  user_action jsonb,
  expires_at timestamptz,
  created_at timestamptz default now(),
  deleted_at timestamptz
);

alter table recomendaciones enable row level security;
create policy recomendaciones_select on recomendaciones for select
  using (espacio_id = any (fn_espacios_usuario_actual()));
create policy recomendaciones_insert on recomendaciones for insert
  with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy recomendaciones_update on recomendaciones for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));
