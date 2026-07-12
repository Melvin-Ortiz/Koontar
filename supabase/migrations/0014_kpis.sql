-- Fase 3 — KPIs: valores calculados en cada cierre
-- Ref: documento-maestro-diseno.md 5.11.
--
-- Los 14 KPIs se calculan (funciones puras, ver NOTAS-FASE-3.md) y su
-- resultado por cierre se guarda aquí para que los gráficos históricos no
-- recalculen sobre miles de movimientos (misma lógica que patrimonio_snapshots).
--
-- Nota de secuencia: cierre_mensual_id se declara sin FK (la tabla
-- `periodos_cierre` se crea en 0015_auditoria_cierres.sql); la FK se cierra ahí.

create type color_semaforo as enum ('rojo', 'amarillo', 'verde');

create table kpi_valores_snapshot (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  kpi_codigo text not null references kpi_catalogo(codigo),
  cierre_mensual_id uuid, -- FK a periodos_cierre añadida en 0015
  valor numeric(14,4) not null,
  semaforo_resultante color_semaforo,
  created_at timestamptz not null default now(),
  unique (espacio_id, kpi_codigo, cierre_mensual_id)
);

create index idx_kpi_valores_snapshot_espacio on kpi_valores_snapshot(espacio_id, kpi_codigo, created_at desc);

-- RLS
alter table kpi_valores_snapshot enable row level security;
create policy kpi_valores_snapshot_select on kpi_valores_snapshot for select using (espacio_id = any (fn_espacios_usuario_actual()));
create policy kpi_valores_snapshot_insert on kpi_valores_snapshot for insert with check (espacio_id = any (fn_espacios_usuario_actual()));
-- sin policy de update: igual que patrimonio_snapshots, un valor de KPI de un
-- cierre ya ocurrido es inmutable; se corrige generando un nuevo cierre.
