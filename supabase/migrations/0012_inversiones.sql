-- Fase 3 — Inversiones (registro MVP, 5.9.2; analítica Fase 2, 5.9.4)
-- Ref: documento-maestro-diseno.md 5.9.

create table activos_inversion (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  cuenta_id uuid references cuentas(id),
  nombre text not null,
  clase clase_activo not null,
  simbolo text,
  moneda_id uuid not null references monedas(id),
  riesgo_manual smallint check (riesgo_manual is null or (riesgo_manual between 1 and 5)),
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_activos_inversion_espacio on activos_inversion(espacio_id) where estado = 'activo';

-- 5.9.2 — cada operación con fecha, cantidad, precio unitario, comisión y TC del día.
create table inversion_operaciones (
  id uuid primary key default gen_random_uuid(),
  activo_inversion_id uuid not null references activos_inversion(id),
  tipo tipo_operacion_inversion not null,
  fecha timestamptz not null default now(),
  cantidad numeric(20,8) not null check (cantidad > 0),
  precio_unitario numeric(18,6),
  comision numeric(14,2) not null default 0,
  tasa_cambio_aplicada numeric(18,6),
  movimiento_id uuid references movimientos(id),
  estado estado_registro not null default 'activo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_inversion_operaciones_precio check (
    tipo not in ('compra', 'venta') or precio_unitario is not null
  )
);

create index idx_inversion_operaciones_activo on inversion_operaciones(activo_inversion_id, fecha);

-- 5.9.2 — captura manual de precio, con histórico (nunca se sobrescribe).
create table inversion_precios_historicos (
  id uuid primary key default gen_random_uuid(),
  activo_inversion_id uuid not null references activos_inversion(id),
  fecha date not null,
  precio numeric(18,6) not null check (precio >= 0),
  fuente text not null default 'manual',
  estado estado_registro not null default 'activo',
  created_at timestamptz not null default now(),
  unique (activo_inversion_id, fecha)
);

create trigger trg_activos_inversion_updated_at before update on activos_inversion for each row execute function fn_set_updated_at();
create trigger trg_inversion_operaciones_updated_at before update on inversion_operaciones for each row execute function fn_set_updated_at();

-- 5.9.3 — costo promedio, valor de mercado y G/P no realizada como vista
-- derivada (no columnas): se recalculan siempre contra las operaciones y el
-- último precio capturado. G/P realizada y rendimientos cobrados (requieren
-- lot-matching en venta) quedan para Fase 5.
create or replace view v_inversion_posiciones
with (security_invoker = true)
as
with compras as (
  select activo_inversion_id,
    sum(cantidad) as cantidad_comprada,
    sum(cantidad * coalesce(precio_unitario, 0) + comision) as costo_total
  from inversion_operaciones
  where estado = 'activo' and tipo = 'compra'
  group by activo_inversion_id
),
ventas as (
  select activo_inversion_id, sum(cantidad) as cantidad_vendida
  from inversion_operaciones
  where estado = 'activo' and tipo = 'venta'
  group by activo_inversion_id
),
ultimo_precio as (
  select distinct on (activo_inversion_id) activo_inversion_id, precio, fecha
  from inversion_precios_historicos
  where estado = 'activo'
  order by activo_inversion_id, fecha desc
)
select
  a.id as activo_inversion_id,
  a.espacio_id,
  a.nombre,
  a.clase,
  (coalesce(c.cantidad_comprada, 0) - coalesce(v.cantidad_vendida, 0)) as cantidad_actual,
  case when coalesce(c.cantidad_comprada, 0) > 0 then round(c.costo_total / c.cantidad_comprada, 8) end as costo_promedio_ponderado,
  up.precio as ultimo_precio,
  up.fecha as ultimo_precio_fecha,
  (coalesce(c.cantidad_comprada, 0) - coalesce(v.cantidad_vendida, 0)) * up.precio as valor_mercado,
  (coalesce(c.cantidad_comprada, 0) - coalesce(v.cantidad_vendida, 0)) * up.precio
    - (coalesce(c.cantidad_comprada, 0) - coalesce(v.cantidad_vendida, 0))
      * (case when coalesce(c.cantidad_comprada, 0) > 0 then c.costo_total / c.cantidad_comprada else 0 end)
    as ganancia_perdida_no_realizada
from activos_inversion a
left join compras c on c.activo_inversion_id = a.id
left join ventas v on v.activo_inversion_id = a.id
left join ultimo_precio up on up.activo_inversion_id = a.id
where a.estado = 'activo';

-- RLS
alter table activos_inversion enable row level security;
create policy activos_inversion_select on activos_inversion for select using (espacio_id = any (fn_espacios_usuario_actual()));
create policy activos_inversion_insert on activos_inversion for insert with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy activos_inversion_update on activos_inversion for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));

alter table inversion_operaciones enable row level security;
create policy inversion_operaciones_select on inversion_operaciones for select using (
  exists (select 1 from activos_inversion a where a.id = activo_inversion_id and a.espacio_id = any (fn_espacios_usuario_actual()))
);
create policy inversion_operaciones_insert on inversion_operaciones for insert with check (
  exists (select 1 from activos_inversion a where a.id = activo_inversion_id and a.espacio_id = any (fn_espacios_usuario_actual()))
);
create policy inversion_operaciones_update on inversion_operaciones for update
  using (exists (select 1 from activos_inversion a where a.id = activo_inversion_id and a.espacio_id = any (fn_espacios_usuario_actual())))
  with check (exists (select 1 from activos_inversion a where a.id = activo_inversion_id and a.espacio_id = any (fn_espacios_usuario_actual())));

alter table inversion_precios_historicos enable row level security;
create policy inversion_precios_historicos_select on inversion_precios_historicos for select using (
  exists (select 1 from activos_inversion a where a.id = activo_inversion_id and a.espacio_id = any (fn_espacios_usuario_actual()))
);
create policy inversion_precios_historicos_insert on inversion_precios_historicos for insert with check (
  exists (select 1 from activos_inversion a where a.id = activo_inversion_id and a.espacio_id = any (fn_espacios_usuario_actual()))
);
create policy inversion_precios_historicos_update on inversion_precios_historicos for update
  using (exists (select 1 from activos_inversion a where a.id = activo_inversion_id and a.espacio_id = any (fn_espacios_usuario_actual())))
  with check (exists (select 1 from activos_inversion a where a.id = activo_inversion_id and a.espacio_id = any (fn_espacios_usuario_actual())));
