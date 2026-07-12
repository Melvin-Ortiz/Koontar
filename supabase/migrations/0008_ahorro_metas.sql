-- Fase 3 — Ahorro y metas: una entidad, cuatro variantes de comportamiento
-- Ref: documento-maestro-diseno.md 5.3, 5.6, 5.7, conclusión #3 (sección 6).
--
-- Decisión de modelado: `monto_acumulado` NO es una columna cacheada — es el
-- saldo de `cuentas.saldo_actual` del bolsillo vinculado (bolsillo_cuenta_id).
-- Fondear una meta ya es una transferencia_interna hacia ese bolsillo (5.6.5);
-- duplicarlo en una columna aparte crearía una segunda fuente de verdad.

create table objetivos_ahorro (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  tipo tipo_objetivo_ahorro not null,
  nombre text not null,
  para_que text, -- campo motivacional del marco SMART (5.6.1)
  monto_objetivo numeric(14,2),
  fecha_objetivo date,
  prioridad int,
  recurrente_anual boolean not null default false,
  bolsillo_cuenta_id uuid references cuentas(id),

  -- campos específicos de fondo_emergencia (5.7.1)
  fe_base_calculo base_calculo_fe default 'esenciales',
  fe_meses_cobertura numeric(4,1) default 6,
  fe_meses_reposicion int default 12,

  -- campos específicos de reto_ahorro (5.3)
  reto_tipo reto_tipo,
  reto_monto_base numeric(14,2),
  reto_incremento numeric(14,2),
  reto_orden reto_orden,
  reto_categorias_congeladas jsonb, -- solo aplica a reto_tipo = 'no_spend'

  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint chk_objetivos_ahorro_fecha check (
    (tipo = 'fondo_emergencia' and fecha_objetivo is null)
    or (tipo <> 'fondo_emergencia' and fecha_objetivo is not null)
  ),
  constraint chk_objetivos_ahorro_monto check (
    tipo in ('fondo_emergencia', 'reto_ahorro') or monto_objetivo is not null
  ),
  constraint chk_objetivos_ahorro_reto check (
    (tipo = 'reto_ahorro' and reto_tipo is not null and reto_monto_base is not null)
    or (tipo <> 'reto_ahorro' and reto_tipo is null)
  )
);

create index idx_objetivos_ahorro_espacio on objetivos_ahorro(espacio_id) where estado = 'activo';

-- Cierra las FKs que 0005 y 0007 dejaron abiertas (objetivos_ahorro no existía todavía).
alter table cuentas
  add constraint cuentas_objetivo_vinculado_id_fkey foreign key (objetivo_vinculado_id) references objetivos_ahorro(id);
alter table presupuesto_lineas
  add constraint presupuesto_lineas_objetivo_ahorro_id_fkey foreign key (objetivo_ahorro_id) references objetivos_ahorro(id);

-- 5.3 — pasos autogenerados de un reto (52 semanas, centavo diario, etc.).
create table objetivo_ahorro_progresion (
  id uuid primary key default gen_random_uuid(),
  objetivo_ahorro_id uuid not null references objetivos_ahorro(id),
  numero_paso int not null,
  fecha_sugerida date,
  monto_objetivo_paso numeric(14,2) not null,
  completado boolean not null default false,
  estado estado_registro not null default 'activo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (objetivo_ahorro_id, numero_paso)
);

-- 5.7.2 — fricción del fondo de emergencia: retiro exige motivo obligatorio,
-- queda en el historial, y dispara el plan de reposición.
create table objetivo_ahorro_retiros (
  id uuid primary key default gen_random_uuid(),
  objetivo_ahorro_id uuid not null references objetivos_ahorro(id),
  movimiento_id uuid references movimientos(id),
  motivo text not null,
  fecha timestamptz not null default now(),
  monto numeric(14,2) not null check (monto > 0),
  estado estado_registro not null default 'activo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_objetivos_ahorro_updated_at before update on objetivos_ahorro for each row execute function fn_set_updated_at();
create trigger trg_objetivo_ahorro_progresion_updated_at before update on objetivo_ahorro_progresion for each row execute function fn_set_updated_at();
create trigger trg_objetivo_ahorro_retiros_updated_at before update on objetivo_ahorro_retiros for each row execute function fn_set_updated_at();

-- Extiende v_presupuesto_lineas_ejecucion (0007) para resolver monto_real de
-- líneas objetivo_ahorro_id: lo aportado al bolsillo de la meta en el periodo.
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
),
real_objetivo as (
  select pl.id as presupuesto_linea_id, coalesce(sum(m.monto), 0) as monto_real
  from presupuesto_lineas pl
  join presupuestos p on p.id = pl.presupuesto_id
  join objetivos_ahorro oa on oa.id = pl.objetivo_ahorro_id
  left join movimientos m
    on m.cuenta_destino_id = oa.bolsillo_cuenta_id
   and m.estado = 'activo'
   and m.tipo = 'transferencia_interna'
   and m.fecha >= p.fecha_inicio
   and m.fecha < p.fecha_fin + interval '1 day'
  where pl.objetivo_ahorro_id is not null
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
  coalesce(rc.monto_real, ro.monto_real, 0) as monto_real,
  coalesce(rc.monto_real, ro.monto_real, 0) - (case
    when pl.modo_asignacion = 'monto_fijo' then pl.monto_fijo
    else round(coalesce(ip.total_ingreso, 0) * coalesce(pl.porcentaje, 0) / 100, 2)
  end) as varianza
from presupuesto_lineas pl
join presupuestos p on p.id = pl.presupuesto_id
left join ingreso_periodo ip on ip.presupuesto_id = p.id
left join real_categoria rc on rc.presupuesto_linea_id = pl.id
left join real_objetivo ro on ro.presupuesto_linea_id = pl.id
where pl.estado = 'activo';

-- Progreso de una meta: monto acumulado = saldo del bolsillo vinculado.
create or replace view v_objetivos_ahorro_progreso
with (security_invoker = true)
as
select
  oa.id as objetivo_ahorro_id,
  oa.espacio_id,
  oa.tipo,
  oa.nombre,
  oa.monto_objetivo,
  oa.fecha_objetivo,
  oa.prioridad,
  c.saldo_actual as monto_acumulado,
  case
    when oa.monto_objetivo is not null and oa.monto_objetivo > 0
      then round(coalesce(c.saldo_actual, 0) / oa.monto_objetivo * 100, 2)
  end as porcentaje_avance
from objetivos_ahorro oa
left join cuentas c on c.id = oa.bolsillo_cuenta_id
where oa.estado = 'activo';

-- RLS
alter table objetivos_ahorro enable row level security;
create policy objetivos_ahorro_select on objetivos_ahorro for select using (espacio_id = any (fn_espacios_usuario_actual()));
create policy objetivos_ahorro_insert on objetivos_ahorro for insert with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy objetivos_ahorro_update on objetivos_ahorro for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));

alter table objetivo_ahorro_progresion enable row level security;
create policy objetivo_ahorro_progresion_select on objetivo_ahorro_progresion for select using (
  exists (select 1 from objetivos_ahorro oa where oa.id = objetivo_ahorro_id and oa.espacio_id = any (fn_espacios_usuario_actual()))
);
create policy objetivo_ahorro_progresion_insert on objetivo_ahorro_progresion for insert with check (
  exists (select 1 from objetivos_ahorro oa where oa.id = objetivo_ahorro_id and oa.espacio_id = any (fn_espacios_usuario_actual()))
);
create policy objetivo_ahorro_progresion_update on objetivo_ahorro_progresion for update
  using (exists (select 1 from objetivos_ahorro oa where oa.id = objetivo_ahorro_id and oa.espacio_id = any (fn_espacios_usuario_actual())))
  with check (exists (select 1 from objetivos_ahorro oa where oa.id = objetivo_ahorro_id and oa.espacio_id = any (fn_espacios_usuario_actual())));

alter table objetivo_ahorro_retiros enable row level security;
create policy objetivo_ahorro_retiros_select on objetivo_ahorro_retiros for select using (
  exists (select 1 from objetivos_ahorro oa where oa.id = objetivo_ahorro_id and oa.espacio_id = any (fn_espacios_usuario_actual()))
);
create policy objetivo_ahorro_retiros_insert on objetivo_ahorro_retiros for insert with check (
  exists (select 1 from objetivos_ahorro oa where oa.id = objetivo_ahorro_id and oa.espacio_id = any (fn_espacios_usuario_actual()))
);
create policy objetivo_ahorro_retiros_update on objetivo_ahorro_retiros for update
  using (exists (select 1 from objetivos_ahorro oa where oa.id = objetivo_ahorro_id and oa.espacio_id = any (fn_espacios_usuario_actual())))
  with check (exists (select 1 from objetivos_ahorro oa where oa.id = objetivo_ahorro_id and oa.espacio_id = any (fn_espacios_usuario_actual())));
