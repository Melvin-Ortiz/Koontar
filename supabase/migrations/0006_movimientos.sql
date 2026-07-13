-- Fase 3 — Movimientos: el motor central del sistema
-- Ref: documento-maestro-diseno.md 5.1.2 (5 tipos de movimiento), 5.1.3 (marcas
-- fijo/variable/hormiga/extraordinario), 5.5.5 (tarjeta: gasto ≠ pago), 5.8.5
-- (libro de movimientos), 7.4 (flujo de información).
--
-- Decisión de modelado crítica: para tipo='gasto', exactamente una de
-- (cuenta_origen_id, tarjeta_id) está presente. Una compra con tarjeta sube el
-- pasivo de la tarjeta, no baja una cuenta; el pago posterior de la tarjeta es
-- una transferencia_interna cuenta→tarjeta, nunca un segundo gasto — así se
-- implementa en columnas la advertencia de doble conteo de 5.5.5.
--
-- Nota de secuencia: tarjeta_id y deuda_id se declaran sin FK aquí (esas
-- tablas se crean en 0010/0011); las FKs se cierran ahí.

create table movimientos (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  tipo tipo_movimiento not null,
  -- clock_timestamp(), no now(): now() se congela al inicio de la transacción,
  -- así que varios movimientos insertados en una misma transacción (ej. un
  -- batch de Edge Function) quedarían con fecha idéntica y v_libro_movimientos
  -- desempataría por movimiento_id (uuid aleatorio) en vez de por orden real
  -- de inserción -- encontrado corriendo el smoke test real.
  fecha timestamptz not null default clock_timestamp(),
  monto numeric(14,2) not null,
  monto_destino numeric(14,2), -- solo si la transferencia cruza de moneda
  cuenta_origen_id uuid references cuentas(id),
  cuenta_destino_id uuid references cuentas(id),
  tarjeta_id uuid, -- FK a tarjetas_credito añadida en 0011
  categoria_id uuid references categorias(id),
  clasificacion_gasto clasificacion_gasto,
  es_hormiga boolean not null default false,
  es_extraordinario boolean not null default false,
  deuda_id uuid, -- FK a deudas añadida en 0010
  monto_interes numeric(14,2),
  monto_capital numeric(14,2),
  tasa_cambio_aplicada numeric(18,6),
  descripcion text,
  conciliado boolean not null default false,
  fecha_conciliacion timestamptz,
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint chk_movimientos_monto_positivo check (tipo = 'ajuste' or monto > 0),
  constraint chk_movimientos_pago_deuda_split check (
    tipo <> 'pago_deuda'
    or (monto_interes is not null and monto_capital is not null and monto = monto_interes + monto_capital)
  ),
  constraint chk_movimientos_gasto_medio_pago check (
    tipo <> 'gasto' or num_nonnulls(cuenta_origen_id, tarjeta_id) = 1
  ),
  constraint chk_movimientos_ingreso_cuenta check (
    tipo <> 'ingreso' or (cuenta_destino_id is not null and cuenta_origen_id is null)
  ),
  constraint chk_movimientos_transferencia_cuentas check (
    tipo <> 'transferencia_interna'
    or (cuenta_origen_id is not null and cuenta_destino_id is not null and cuenta_origen_id <> cuenta_destino_id)
  ),
  constraint chk_movimientos_pago_deuda_cuenta check (
    tipo <> 'pago_deuda' or (cuenta_origen_id is not null and deuda_id is not null and cuenta_destino_id is null)
  ),
  constraint chk_movimientos_ajuste_cuenta check (
    tipo <> 'ajuste' or (cuenta_origen_id is not null and cuenta_destino_id is null)
  ),
  constraint chk_movimientos_tarjeta_solo_gasto check (tarjeta_id is null or tipo = 'gasto'),
  constraint chk_movimientos_deuda_solo_pago check (deuda_id is null or tipo = 'pago_deuda')
);

create index idx_movimientos_espacio_fecha on movimientos(espacio_id, fecha desc) where estado = 'activo';
create index idx_movimientos_cuenta_origen on movimientos(cuenta_origen_id) where cuenta_origen_id is not null;
create index idx_movimientos_cuenta_destino on movimientos(cuenta_destino_id) where cuenta_destino_id is not null;
create index idx_movimientos_categoria on movimientos(categoria_id) where categoria_id is not null;
create index idx_movimientos_conciliacion on movimientos(espacio_id, conciliado) where estado = 'activo';

create trigger trg_movimientos_updated_at before update on movimientos for each row execute function fn_set_updated_at();

-- 5.8.5 — el libro de movimientos NO es un modelo de datos nuevo: es una vista
-- sobre `movimientos` que expande cada fila en 1-2 "patas" (débito/crédito por
-- cuenta) y calcula el saldo corriente con una window function. Esta misma
-- vista alimenta tanto el resumen amigable del Modo Simple como el libro de
-- movimientos del Modo Avanzado — decisión de diseño explícita del documento.
create or replace view v_libro_movimientos
with (security_invoker = true) -- crítico: sin esto, la vista se evalúa con los
  -- privilegios de su dueño (el rol de migración) y puede saltarse RLS de
  -- `movimientos` en vez de aplicar las políticas del usuario que consulta.
as
select
  leg.movimiento_id,
  leg.espacio_id,
  leg.cuenta_id,
  m.fecha,
  m.tipo,
  m.descripcion,
  m.categoria_id,
  leg.debito,
  leg.credito,
  m.conciliado,
  m.fecha_conciliacion,
  sum(coalesce(leg.credito, 0) - coalesce(leg.debito, 0)) over (
    partition by leg.cuenta_id
    order by m.fecha, leg.movimiento_id
    rows between unbounded preceding and current row
  ) as saldo_resultante
from (
  -- pata "origen": gasto (con cuenta), transferencia saliente, pago_deuda,
  -- y ajuste (en ambos signos — su única cuenta es siempre cuenta_origen_id).
  select
    m.id as movimiento_id, m.espacio_id, m.cuenta_origen_id as cuenta_id,
    case when m.tipo = 'ajuste' and m.monto >= 0 then m.monto end as credito,
    case
      when m.tipo in ('gasto', 'transferencia_interna', 'pago_deuda') then m.monto
      when m.tipo = 'ajuste' and m.monto < 0 then abs(m.monto)
    end as debito
  from movimientos m
  where m.estado = 'activo'
    and m.cuenta_origen_id is not null
    and m.tipo in ('gasto', 'transferencia_interna', 'pago_deuda', 'ajuste')

  union all

  -- pata "destino": ingreso, transferencia entrante.
  select
    m.id, m.espacio_id, m.cuenta_destino_id,
    case
      when m.tipo = 'ingreso' then m.monto
      when m.tipo = 'transferencia_interna' then coalesce(m.monto_destino, m.monto)
    end as credito,
    null::numeric(14,2) as debito
  from movimientos m
  where m.estado = 'activo'
    and m.cuenta_destino_id is not null
    and m.tipo in ('ingreso', 'transferencia_interna')
) leg
join movimientos m on m.id = leg.movimiento_id
where leg.debito is not null or leg.credito is not null;

-- Trigger de saldo: mantiene cuentas.saldo_actual como caché. Revierte el
-- efecto anterior en UPDATE (incl. anulación) y aplica el nuevo si el
-- movimiento queda activo — así anular un movimiento deshace su efecto en el
-- saldo sin borrar el registro (soft delete universal, 5.19).
create or replace function fn_movimientos_actualizar_saldo_cuentas()
returns trigger
language plpgsql
as $$
begin
  -- Nota: se usa TG_OP, no "old is not null" / "new is not null" -- para un
  -- tipo fila (record), "x IS NOT NULL" en SQL es verdadero solo si TODAS sus
  -- columnas son no-nulas, no si el registro está asignado. `movimientos`
  -- tiene muchas columnas nullable, así que ese chequeo nunca se cumplía y
  -- el trigger quedaba inerte -- encontrado corriendo el smoke test real.
  if TG_OP = 'UPDATE' and old.estado = 'activo' then
    if old.cuenta_origen_id is not null then
      update cuentas set saldo_actual = saldo_actual + (case
        when old.tipo in ('gasto', 'transferencia_interna', 'pago_deuda') then old.monto
        when old.tipo = 'ajuste' then -old.monto
        else 0
      end)
      where id = old.cuenta_origen_id;
    end if;
    if old.cuenta_destino_id is not null then
      update cuentas set saldo_actual = saldo_actual - (case
        when old.tipo = 'ingreso' then old.monto
        when old.tipo = 'transferencia_interna' then coalesce(old.monto_destino, old.monto)
        else 0
      end)
      where id = old.cuenta_destino_id;
    end if;
  end if;

  if TG_OP in ('INSERT', 'UPDATE') and new.estado = 'activo' then
    if new.cuenta_origen_id is not null then
      update cuentas set saldo_actual = saldo_actual + (case
        when new.tipo in ('gasto', 'transferencia_interna', 'pago_deuda') then -new.monto
        when new.tipo = 'ajuste' then new.monto
        else 0
      end)
      where id = new.cuenta_origen_id;
    end if;
    if new.cuenta_destino_id is not null then
      update cuentas set saldo_actual = saldo_actual + (case
        when new.tipo = 'ingreso' then new.monto
        when new.tipo = 'transferencia_interna' then coalesce(new.monto_destino, new.monto)
        else 0
      end)
      where id = new.cuenta_destino_id;
    end if;
  end if;

  return coalesce(new, old);
end;
$$;

create trigger trg_movimientos_saldo_cuentas
  after insert or update on movimientos
  for each row execute function fn_movimientos_actualizar_saldo_cuentas();

-- RLS
alter table movimientos enable row level security;
create policy movimientos_select on movimientos for select using (espacio_id = any (fn_espacios_usuario_actual()));
create policy movimientos_insert on movimientos for insert with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy movimientos_update on movimientos for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));

-- v_libro_movimientos se creó con security_invoker = true (arriba): hereda
-- las políticas de `movimientos` evaluadas como el usuario que consulta, no
-- como el dueño de la vista — un usuario solo ve las filas cuyo movimiento
-- subyacente puede leer.
