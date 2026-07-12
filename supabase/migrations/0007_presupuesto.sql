-- Fase 3 — Presupuesto: UN motor, no cinco
-- Ref: documento-maestro-diseno.md 5.2 (metodologías como configuración del
-- mismo motor), 5.2.8 (conceptos transversales), conclusión #2 (sección 6).
--
-- Decisión de modelado: "estado" en `presupuestos` queda reservado, en toda
-- esta base, para el soft-delete universal (estado_registro). El ciclo
-- abierto/cerrado del propio presupuesto (distinto del cierre mensual de
-- 0015) usa una columna separada `cerrado` para no chocar semánticamente.

create table presupuestos (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  periodo periodo_presupuesto not null default 'mensual',
  fecha_inicio date not null,
  fecha_fin date not null,
  plantilla_porcentual_id uuid references plantillas_porcentuales(id),
  cerrado boolean not null default false,
  fecha_cierre timestamptz,
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_presupuestos_fechas check (fecha_fin >= fecha_inicio)
);

create index idx_presupuestos_espacio on presupuestos(espacio_id, fecha_inicio desc) where estado = 'activo';

-- 5.2.4/6.3 — CHECK "exactamente una de categoria_id/objetivo_ahorro_id":
-- así "presupuesto por objetivos" es una línea más de este motor, no un
-- módulo aparte. FK a objetivos_ahorro se cierra en 0008 (creada después).
create table presupuesto_lineas (
  id uuid primary key default gen_random_uuid(),
  presupuesto_id uuid not null references presupuestos(id),
  categoria_id uuid references categorias(id),
  objetivo_ahorro_id uuid, -- FK a objetivos_ahorro añadida en 0008
  modo_asignacion modo_asignacion not null,
  monto_fijo numeric(14,2),
  porcentaje numeric(5,2) check (porcentaje is null or (porcentaje >= 0 and porcentaje <= 100)),
  rollover boolean not null default false,
  prioridad int,
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_presupuesto_lineas_una_asignacion check (
    num_nonnulls(categoria_id, objetivo_ahorro_id) = 1
  ),
  constraint chk_presupuesto_lineas_modo check (
    (modo_asignacion = 'monto_fijo' and monto_fijo is not null and porcentaje is null)
    or (modo_asignacion = 'porcentaje' and porcentaje is not null and monto_fijo is null)
  )
);

create index idx_presupuesto_lineas_presupuesto on presupuesto_lineas(presupuesto_id) where estado = 'activo';

create trigger trg_presupuestos_updated_at before update on presupuestos for each row execute function fn_set_updated_at();
create trigger trg_presupuesto_lineas_updated_at before update on presupuesto_lineas for each row execute function fn_set_updated_at();

-- Varianza y el contador ZBB "Por asignar: RD$X" (5.2.1, 5.2.8) son vistas
-- derivadas, no columnas — se recalculan siempre contra `movimientos`.
--
-- Nota de alcance: esta versión resuelve monto_real para líneas por
-- categoría (el caso común) y monto_presupuestado para ambos modos de
-- asignación (monto fijo y % del ingreso del periodo). Las líneas de tipo
-- objetivo_ahorro_id se incorporan al cálculo de monto_real en 0008
-- (create or replace view), una vez existe `objetivos_ahorro`.
create or replace view v_presupuesto_lineas_ejecucion
with (security_invoker = true)
as
with ingreso_periodo as (
  select p.id as presupuesto_id, coalesce(sum(m.monto), 0) as total_ingreso
  from presupuestos p
  left join movimientos m
    on m.espacio_id = p.espacio_id
   and m.estado = 'activo'
   and m.tipo = 'ingreso'
   and m.fecha >= p.fecha_inicio
   and m.fecha < p.fecha_fin + interval '1 day'
  group by p.id
),
real_categoria as (
  select pl.id as presupuesto_linea_id, coalesce(sum(m.monto), 0) as monto_real
  from presupuesto_lineas pl
  join presupuestos p on p.id = pl.presupuesto_id
  left join movimientos m
    on m.categoria_id = pl.categoria_id
   and m.estado = 'activo'
   and m.tipo = 'gasto'
   and m.fecha >= p.fecha_inicio
   and m.fecha < p.fecha_fin + interval '1 day'
  where pl.categoria_id is not null
  group by pl.id
)
select
  pl.id as presupuesto_linea_id,
  pl.presupuesto_id,
  p.espacio_id,
  pl.categoria_id,
  pl.objetivo_ahorro_id,
  pl.modo_asignacion,
  pl.rollover,
  pl.prioridad,
  case
    when pl.modo_asignacion = 'monto_fijo' then pl.monto_fijo
    else round(coalesce(ip.total_ingreso, 0) * coalesce(pl.porcentaje, 0) / 100, 2)
  end as monto_presupuestado,
  coalesce(rc.monto_real, 0) as monto_real,
  coalesce(rc.monto_real, 0) - (case
    when pl.modo_asignacion = 'monto_fijo' then pl.monto_fijo
    else round(coalesce(ip.total_ingreso, 0) * coalesce(pl.porcentaje, 0) / 100, 2)
  end) as varianza
from presupuesto_lineas pl
join presupuestos p on p.id = pl.presupuesto_id
left join ingreso_periodo ip on ip.presupuesto_id = p.id
left join real_categoria rc on rc.presupuesto_linea_id = pl.id
where pl.estado = 'activo';

create or replace view v_presupuesto_resumen
with (security_invoker = true)
as
with totales as (
  select
    p.id as presupuesto_id,
    p.espacio_id,
    p.periodo,
    p.fecha_inicio,
    p.fecha_fin,
    p.cerrado,
    coalesce((
      select sum(m.monto) from movimientos m
      where m.espacio_id = p.espacio_id and m.estado = 'activo' and m.tipo = 'ingreso'
        and m.fecha >= p.fecha_inicio and m.fecha < p.fecha_fin + interval '1 day'
    ), 0) as total_ingreso_periodo,
    coalesce((
      select sum(le.monto_presupuestado) from v_presupuesto_lineas_ejecucion le
      where le.presupuesto_id = p.id
    ), 0) as total_asignado
  from presupuestos p
)
select *, (total_ingreso_periodo - total_asignado) as por_asignar
from totales;

-- RLS
alter table presupuestos enable row level security;
create policy presupuestos_select on presupuestos for select using (espacio_id = any (fn_espacios_usuario_actual()));
create policy presupuestos_insert on presupuestos for insert with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy presupuestos_update on presupuestos for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));

alter table presupuesto_lineas enable row level security;
create policy presupuesto_lineas_select on presupuesto_lineas for select using (
  exists (select 1 from presupuestos p where p.id = presupuesto_id and p.espacio_id = any (fn_espacios_usuario_actual()))
);
create policy presupuesto_lineas_insert on presupuesto_lineas for insert with check (
  exists (select 1 from presupuestos p where p.id = presupuesto_id and p.espacio_id = any (fn_espacios_usuario_actual()))
);
create policy presupuesto_lineas_update on presupuesto_lineas for update
  using (exists (select 1 from presupuestos p where p.id = presupuesto_id and p.espacio_id = any (fn_espacios_usuario_actual())))
  with check (exists (select 1 from presupuestos p where p.id = presupuesto_id and p.espacio_id = any (fn_espacios_usuario_actual())));
