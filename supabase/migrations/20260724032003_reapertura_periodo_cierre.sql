-- Fase D (documento maestro 5.19) — reapertura de un periodo cerrado.
--
-- El modelo ya tenía los campos (`periodos_cierre.reabierto`,
-- `motivo_reapertura`, desde 0015) pero ninguna acción los usaba todavía.
-- Ref sesión de cierre mensual: "reejecutar un cierre reabierto falla, a
-- propósito, sin arreglo automático" -- `patrimonio_snapshots` y
-- `kpi_valores_snapshot` no tenían policy de UPDATE (snapshot inmutable por
-- diseño) y sus columnas `unique` bloquean una segunda fila para el mismo
-- periodo. Esta migración resuelve eso: reabrir + recerrar ANULA (soft
-- delete, nunca DELETE) el snapshot/KPIs viejos e inserta los nuevos -- nada
-- se pierde en silencio, el snapshot anulado sigue siendo consultable.

-- 1. kpi_valores_snapshot gana el mismo triplete estado/fecha_estado/
--    motivo_estado que ya usa el resto del esquema (patrimonio_snapshots ya
--    tenía `estado` desde 0013, solo le faltaban fecha_estado/motivo_estado).
alter table kpi_valores_snapshot add column estado estado_registro not null default 'activo';
alter table kpi_valores_snapshot add column fecha_estado timestamptz;
alter table kpi_valores_snapshot add column motivo_estado text;
alter table patrimonio_snapshots add column fecha_estado timestamptz;
alter table patrimonio_snapshots add column motivo_estado text;

-- 2. UNIQUE -> índice parcial "solo entre activos" (mismo patrón que
--    uq_deuda_amortizacion_version_vigente, 0010): permite anular el
--    snapshot/KPI de un periodo reabierto y volver a insertar uno nuevo para
--    la misma fecha_corte/cierre sin violar unicidad.
alter table patrimonio_snapshots drop constraint patrimonio_snapshots_espacio_id_fecha_corte_key;
create unique index uq_patrimonio_snapshots_activo
  on patrimonio_snapshots(espacio_id, fecha_corte)
  where estado = 'activo';

alter table kpi_valores_snapshot drop constraint kpi_valores_snapshot_espacio_id_kpi_codigo_cierre_mensual_i_key;
create unique index uq_kpi_valores_snapshot_activo
  on kpi_valores_snapshot(espacio_id, kpi_codigo, cierre_mensual_id)
  where estado = 'activo';

-- 3. Ambas tablas ganan policy de UPDATE -- antes deliberadamente no la
--    tenían ("snapshot inmutable, se corrige generando un nuevo cierre").
--    Sigue sin ser un UPDATE de valores: el servidor solo usa esto para
--    marcar estado='anulado' al reabrir+recerrar, nunca para modificar
--    total_activos/valor de un snapshot ya guardado.
create policy patrimonio_snapshots_update on patrimonio_snapshots for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));

create policy kpi_valores_snapshot_update on kpi_valores_snapshot for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));
