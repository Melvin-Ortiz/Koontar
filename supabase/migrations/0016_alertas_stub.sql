-- Fase 3 — Catálogo de reglas de alerta (stub, sin evaluador)
-- Ref: documento-maestro-diseno.md 5.13, 7.3.3.
--
-- Decisión de modelado: `condicion`/`accion`/`parametros` usan jsonb genérico
-- en vez de un esquema de condiciones normalizado — normalizarlo ahora sería
-- diseño especulativo de un evaluador (Edge Function + Cron, 7.3.3) que no
-- existe todavía en esta fase. Cada fila es una instancia del catálogo de
-- 5.13 (pago próximo, corte de tarjeta, presupuesto al límite, etc.).

create table reglas_alerta (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  codigo text not null, -- ej. 'pago_prestamo_proximo', 'utilizacion_alta'
  nombre text not null,
  condicion jsonb not null,
  accion jsonb not null,
  parametros jsonb not null default '{}'::jsonb,
  canal text[] not null default '{in_app}',
  activa boolean not null default true,
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_reglas_alerta_espacio on reglas_alerta(espacio_id) where estado = 'activo' and activa = true;

create trigger trg_reglas_alerta_updated_at before update on reglas_alerta for each row execute function fn_set_updated_at();

-- RLS
alter table reglas_alerta enable row level security;
create policy reglas_alerta_select on reglas_alerta for select using (espacio_id = any (fn_espacios_usuario_actual()));
create policy reglas_alerta_insert on reglas_alerta for insert with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy reglas_alerta_update on reglas_alerta for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));
