-- Fase 3 — Tarjetas de crédito
-- Ref: documento-maestro-diseno.md 5.5 (ciclo corte→pago, utilización, mínimo).
--
-- Decisión de modelado: `tarjetas_credito` es extensión 1:1 de `deudas`
-- (deuda_id único), no una fusión ni una entidad paralela — evita ~8 columnas
-- NULL en cada fila de deuda que no es tarjeta. `fórmula_mínimo` se modela
-- como 3 columnas estructuradas (no expresión libre), pedido explícito del
-- usuario como "parámetros": cada emisor la define distinto (5.5.2).

create table tarjetas_credito (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  deuda_id uuid not null unique references deudas(id),
  emisor text not null,
  red red_tarjeta,
  limite_credito numeric(14,2) not null check (limite_credito > 0),
  dia_corte int not null check (dia_corte between 1 and 31),
  dia_pago int not null check (dia_pago between 1 and 31),
  formula_minimo_pct_capital numeric(5,2) not null default 0 check (formula_minimo_pct_capital between 0 and 100),
  formula_minimo_cargo_fijo numeric(14,2) not null default 0,
  formula_minimo_incluye_interes boolean not null default true,
  color text,
  alias text,
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_tarjetas_credito_espacio on tarjetas_credito(espacio_id) where estado = 'activo';

-- Cierra la FK que 0006_movimientos.sql dejó abierta.
alter table movimientos
  add constraint movimientos_tarjeta_id_fkey foreign key (tarjeta_id) references tarjetas_credito(id);

create trigger trg_tarjetas_credito_updated_at before update on tarjetas_credito for each row execute function fn_set_updated_at();

-- Trigger de saldo (parte 2 de 2, ver 0010): un gasto pagado con tarjeta sube
-- el saldo de la deuda subyacente — el gasto NUNCA baja una cuenta bancaria
-- (5.5.5, doble conteo). El pago posterior de la tarjeta es una
-- transferencia_interna cuenta→tarjeta y ya lo cubre trg_movimientos_saldo_cuentas
-- (0006) del lado de la cuenta; el lado de la deuda para ESE pago lo cubre
-- trg_movimientos_saldo_deudas_pago (0010) porque un pago de tarjeta se
-- registra como tipo='pago_deuda', no como transferencia simple. Este
-- trigger cubre exclusivamente el consumo (tipo='gasto' con tarjeta_id).
create or replace function fn_movimientos_actualizar_saldo_deudas_tarjeta()
returns trigger
language plpgsql
as $$
declare
  v_deuda_id_old uuid;
  v_deuda_id_new uuid;
begin
  -- TG_OP, no "old/new is not null" -- ver el comentario en
  -- fn_movimientos_actualizar_saldo_cuentas (0006) sobre por qué ese chequeo
  -- de fila no funciona con columnas nullable.
  if TG_OP = 'UPDATE' and old.estado = 'activo' and old.tipo = 'gasto' and old.tarjeta_id is not null then
    select deuda_id into v_deuda_id_old from tarjetas_credito where id = old.tarjeta_id;
    if v_deuda_id_old is not null then
      update deudas set saldo_actual = saldo_actual - old.monto where id = v_deuda_id_old;
    end if;
  end if;

  if TG_OP in ('INSERT', 'UPDATE') and new.estado = 'activo' and new.tipo = 'gasto' and new.tarjeta_id is not null then
    select deuda_id into v_deuda_id_new from tarjetas_credito where id = new.tarjeta_id;
    if v_deuda_id_new is not null then
      update deudas set saldo_actual = saldo_actual + new.monto where id = v_deuda_id_new;
    end if;
  end if;

  return coalesce(new, old);
end;
$$;

create trigger trg_movimientos_saldo_deudas_tarjeta
  after insert or update on movimientos
  for each row execute function fn_movimientos_actualizar_saldo_deudas_tarjeta();

-- 5.5.4 — utilización por tarjeta (Σ saldos ÷ Σ límites es una agregación
-- trivial de esta vista; se resuelve en Fase 5, no aquí).
create or replace view v_tarjetas_utilizacion
with (security_invoker = true)
as
select
  t.id as tarjeta_id,
  t.espacio_id,
  t.emisor,
  t.alias,
  d.saldo_actual,
  t.limite_credito,
  case when t.limite_credito > 0 then round(d.saldo_actual / t.limite_credito * 100, 2) end as utilizacion_pct
from tarjetas_credito t
join deudas d on d.id = t.deuda_id
where t.estado = 'activo';

-- RLS
alter table tarjetas_credito enable row level security;
create policy tarjetas_credito_select on tarjetas_credito for select using (espacio_id = any (fn_espacios_usuario_actual()));
create policy tarjetas_credito_insert on tarjetas_credito for insert with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy tarjetas_credito_update on tarjetas_credito for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));
