-- Fase 3 — Cuentas y tasas de cambio
-- Ref: documento-maestro-diseno.md 5.8 (tipos de cuenta, multimoneda, bolsillos).
--
-- Decisión de modelado: el "bolsillo virtual" (5.3, 5.8.1) es una fila
-- autorreferenciada en `cuentas` (cuenta_padre_id), no una tabla aparte —
-- comparte moneda/estado/RLS y hace trivial "saldo banco = Σ bolsillos + libre".
--
-- Nota de secuencia: cuentas.objetivo_vinculado_id se declara sin FK (la tabla
-- `objetivos_ahorro` se crea en 0008_ahorro_metas.sql); la FK se cierra ahí.

create table cuentas (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  tipo tipo_cuenta not null,
  nombre text not null,
  banco_id uuid references bancos(id),
  moneda_id uuid not null references monedas(id),
  saldo_actual numeric(14,2) not null default 0, -- caché mantenido por trigger (0006)
  cuenta_padre_id uuid references cuentas(id), -- bolsillo virtual → cuenta real
  categoria_vinculada_id uuid references categorias(id),
  objetivo_vinculado_id uuid, -- FK a objetivos_ahorro añadida en 0008
  saldo_conciliado_manual numeric(14,2),
  fecha_ultima_conciliacion timestamptz,
  color text,
  alias text,
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_cuentas_bolsillo_padre check (
    (tipo = 'bolsillo_virtual' and cuenta_padre_id is not null)
    or (tipo <> 'bolsillo_virtual' and cuenta_padre_id is null)
  )
);

create index idx_cuentas_espacio on cuentas(espacio_id) where estado = 'activo';
create index idx_cuentas_padre on cuentas(cuenta_padre_id) where cuenta_padre_id is not null;

-- 5.8.2 — captura manual de tipo de cambio, con histórico (nunca se sobrescribe).
create table tasas_cambio (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  moneda_origen_id uuid not null references monedas(id),
  moneda_destino_id uuid not null references monedas(id),
  tasa numeric(18,6) not null check (tasa > 0),
  fecha date not null,
  fuente text not null default 'manual',
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_tasas_cambio_monedas_distintas check (moneda_origen_id <> moneda_destino_id)
);

create index idx_tasas_cambio_lookup
  on tasas_cambio(espacio_id, moneda_origen_id, moneda_destino_id, fecha desc);

create trigger trg_cuentas_updated_at before update on cuentas for each row execute function fn_set_updated_at();
create trigger trg_tasas_cambio_updated_at before update on tasas_cambio for each row execute function fn_set_updated_at();

-- RLS: patrón uniforme espacio_id.
alter table cuentas enable row level security;
create policy cuentas_select on cuentas for select using (espacio_id = any (fn_espacios_usuario_actual()));
create policy cuentas_insert on cuentas for insert with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy cuentas_update on cuentas for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));

alter table tasas_cambio enable row level security;
create policy tasas_cambio_select on tasas_cambio for select using (espacio_id = any (fn_espacios_usuario_actual()));
create policy tasas_cambio_insert on tasas_cambio for insert with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy tasas_cambio_update on tasas_cambio for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));
