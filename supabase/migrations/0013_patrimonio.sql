-- Fase 3 — Patrimonio neto y snapshots
-- Ref: documento-maestro-diseno.md 5.10.
--
-- Decisión de modelado: "cero digitación redundante" (5.10.2) — cuentas,
-- inversiones, tarjetas y préstamos ya alimentan el patrimonio por sí solos;
-- lo único de entrada manual son los bienes de uso. El patrimonio ACTUAL
-- (activos−pasivos en vivo, con conversión multimoneda) no se modela como
-- vista en esta fase: requiere resolver tasas_cambio por par de monedas al
-- momento de la consulta, que es lógica de aplicación (Fase 5), no
-- agregación SQL pura. Lo que sí es de esta fase es el snapshot inmutable
-- (5.10.2, "la foto mensual") que alimenta el gráfico de evolución.

create table bienes_uso (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  nombre text not null,
  tipo text not null, -- 'casa', 'vehiculo', 'equipo', 'otro' — catálogo abierto, no cerrado
  valor_estimado numeric(14,2) not null check (valor_estimado >= 0),
  fecha_valoracion date not null default current_date,
  depreciacion_anual_pct numeric(5,2) check (depreciacion_anual_pct is null or (depreciacion_anual_pct between 0 and 100)),
  deuda_vinculada_id uuid references deudas(id),
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_bienes_uso_espacio on bienes_uso(espacio_id) where estado = 'activo';

-- Cierra la FK que 0010_deudas.sql dejó abierta.
alter table deudas
  add constraint deudas_activo_vinculado_id_fkey foreign key (activo_vinculado_id) references bienes_uso(id);

-- 5.10.2 — snapshot inmutable al cierre de cada mes: patrimonio_neto es una
-- columna generada (nunca diverge de sus componentes) y `detalle` guarda el
-- desglose por componente (líquidos, inversiones, bienes, por cobrar / cada
-- tipo de pasivo) sin forzar una tabla hija normalizada por cada componente.
--
-- Nota de secuencia: cierre_mensual_id se declara sin FK (la tabla
-- `periodos_cierre` se crea en 0015_auditoria_cierres.sql); la FK se cierra ahí.
create table patrimonio_snapshots (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  fecha_corte date not null,
  total_activos numeric(14,2) not null,
  total_pasivos numeric(14,2) not null,
  patrimonio_neto numeric(14,2) generated always as (total_activos - total_pasivos) stored,
  detalle jsonb,
  cierre_mensual_id uuid, -- FK a periodos_cierre añadida en 0015
  estado estado_registro not null default 'activo',
  created_at timestamptz not null default now(),
  unique (espacio_id, fecha_corte)
);

create index idx_patrimonio_snapshots_espacio on patrimonio_snapshots(espacio_id, fecha_corte desc);

create trigger trg_bienes_uso_updated_at before update on bienes_uso for each row execute function fn_set_updated_at();

-- RLS
alter table bienes_uso enable row level security;
create policy bienes_uso_select on bienes_uso for select using (espacio_id = any (fn_espacios_usuario_actual()));
create policy bienes_uso_insert on bienes_uso for insert with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy bienes_uso_update on bienes_uso for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));

alter table patrimonio_snapshots enable row level security;
create policy patrimonio_snapshots_select on patrimonio_snapshots for select using (espacio_id = any (fn_espacios_usuario_actual()));
create policy patrimonio_snapshots_insert on patrimonio_snapshots for insert with check (espacio_id = any (fn_espacios_usuario_actual()));
-- sin policy de update: un snapshot es inmutable por definición (5.10.2, "la
-- foto mensual"); corregirlo significa generar uno nuevo, no editar el viejo.
