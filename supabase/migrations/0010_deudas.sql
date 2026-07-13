-- Fase 3 — Deudas: motor de amortización con 3 sistemas ("es un if, no un módulo")
-- Ref: documento-maestro-diseno.md 5.4 (deudas y créditos), 5.4.3 (amortización),
-- 5.4.4 (estrategias de pago), conclusión #5 (sección 6).
--
-- Decisión de modelado: `sistema_amortizacion` es columna discriminadora en
-- una sola tabla `deudas`, y las tablas de amortización se VERSIONAN — nunca
-- se sobrescriben al regenerarse por un abono a capital (soft delete
-- universal aplicado a un recálculo, no solo a una anulación).
--
-- Nota de secuencia: deudas.activo_vinculado_id se declara sin FK (la tabla
-- `bienes_uso` se crea en 0013_patrimonio.sql); la FK se cierra ahí.

create table deudas (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  tipo tipo_deuda not null,
  nombre text not null,
  entidad_acreedora text,
  monto_principal_original numeric(14,2) not null check (monto_principal_original > 0),
  saldo_actual numeric(14,2) not null, -- inicializado = monto_principal_original (trigger abajo)
  moneda_id uuid not null references monedas(id),
  tasa_valor numeric(9,6), -- fracción (0.240000); null para deuda informal sin tasa
  tasa_tipo tasa_tipo,
  tasa_capitalizacion tasa_capitalizacion default 'mensual',
  sistema_amortizacion sistema_amortizacion, -- null para tarjeta_credito (ciclo propio, 0011) e informal
  plazo_meses int,
  cuota_fija numeric(14,2),
  dia_pago int check (dia_pago is null or (dia_pago between 1 and 31)),
  activo_vinculado_id uuid, -- FK a bienes_uso añadida en 0013 (préstamo vehicular/hipoteca)
  orden_estrategia int, -- orden arrastrable para bola de nieve / avalancha / manual (5.4.4)
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_deudas_espacio on deudas(espacio_id) where estado = 'activo';

-- Cierra la FK que 0006_movimientos.sql dejó abierta.
alter table movimientos
  add constraint movimientos_deuda_id_fkey foreign key (deuda_id) references deudas(id);

create or replace function fn_deudas_inicializar_saldo()
returns trigger
language plpgsql
as $$
begin
  if new.saldo_actual is null then
    new.saldo_actual := new.monto_principal_original;
  end if;
  return new;
end;
$$;

create trigger trg_deudas_inicializar_saldo
  before insert on deudas
  for each row execute function fn_deudas_inicializar_saldo();

create trigger trg_deudas_updated_at before update on deudas for each row execute function fn_set_updated_at();

-- 5.4.3 — cada regeneración (abono a capital, refinanciamiento) crea una
-- nueva versión; la anterior queda vigente=false, nunca se borra ni sobrescribe.
create table deuda_amortizacion_versiones (
  id uuid primary key default gen_random_uuid(),
  deuda_id uuid not null references deudas(id),
  motivo_generacion motivo_generacion_amortizacion not null,
  fecha_generacion timestamptz not null default now(),
  vigente boolean not null default true,
  estado estado_registro not null default 'activo',
  created_at timestamptz not null default now()
);

-- Solo una versión vigente por deuda a la vez.
create unique index uq_deuda_amortizacion_version_vigente
  on deuda_amortizacion_versiones(deuda_id)
  where vigente = true;

create table deuda_amortizacion_cuotas (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references deuda_amortizacion_versiones(id),
  numero_cuota int not null,
  fecha_vencimiento date not null,
  cuota numeric(14,2) not null,
  interes numeric(14,2) not null,
  capital numeric(14,2) not null,
  saldo numeric(14,2) not null,
  pagada boolean not null default false,
  movimiento_id uuid references movimientos(id),
  estado estado_registro not null default 'activo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (version_id, numero_cuota),
  constraint chk_deuda_cuotas_suma check (cuota = interes + capital)
);

create index idx_deuda_amortizacion_cuotas_version on deuda_amortizacion_cuotas(version_id, numero_cuota);

-- 5.4.3 — pagos anticipados: reducir_plazo (misma cuota, termina antes) o
-- reducir_cuota (mismo plazo, cuota menor). Cada abono apunta a la versión
-- de tabla que generó.
create table deuda_abonos_capital (
  id uuid primary key default gen_random_uuid(),
  deuda_id uuid not null references deudas(id),
  fecha date not null default current_date,
  monto numeric(14,2) not null check (monto > 0),
  efecto efecto_abono not null,
  version_resultante_id uuid references deuda_amortizacion_versiones(id),
  movimiento_id uuid references movimientos(id),
  estado estado_registro not null default 'activo',
  created_at timestamptz not null default now()
);

create trigger trg_deuda_amortizacion_cuotas_updated_at before update on deuda_amortizacion_cuotas for each row execute function fn_set_updated_at();

-- Trigger de saldo (parte 1 de 2): la porción de capital de un pago_deuda
-- reduce deudas.saldo_actual. La parte 2 (compra con tarjeta sube el saldo de
-- la deuda subyacente) se agrega en 0011, una vez existe tarjetas_credito
-- para resolver tarjeta_id → deuda_id.
create or replace function fn_movimientos_actualizar_saldo_deudas_pago()
returns trigger
language plpgsql
as $$
begin
  -- TG_OP, no "old/new is not null" -- ver el comentario en
  -- fn_movimientos_actualizar_saldo_cuentas (0006) sobre por qué ese chequeo
  -- de fila no funciona con columnas nullable.
  if TG_OP = 'UPDATE' and old.estado = 'activo' and old.tipo = 'pago_deuda' and old.deuda_id is not null then
    update deudas set saldo_actual = saldo_actual + old.monto_capital where id = old.deuda_id;
  end if;
  if TG_OP in ('INSERT', 'UPDATE') and new.estado = 'activo' and new.tipo = 'pago_deuda' and new.deuda_id is not null then
    update deudas set saldo_actual = saldo_actual - new.monto_capital where id = new.deuda_id;
  end if;
  return coalesce(new, old);
end;
$$;

create trigger trg_movimientos_saldo_deudas_pago
  after insert or update on movimientos
  for each row execute function fn_movimientos_actualizar_saldo_deudas_pago();

-- RLS
alter table deudas enable row level security;
create policy deudas_select on deudas for select using (espacio_id = any (fn_espacios_usuario_actual()));
create policy deudas_insert on deudas for insert with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy deudas_update on deudas for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));

alter table deuda_amortizacion_versiones enable row level security;
create policy deuda_amortizacion_versiones_select on deuda_amortizacion_versiones for select using (
  exists (select 1 from deudas d where d.id = deuda_id and d.espacio_id = any (fn_espacios_usuario_actual()))
);
create policy deuda_amortizacion_versiones_insert on deuda_amortizacion_versiones for insert with check (
  exists (select 1 from deudas d where d.id = deuda_id and d.espacio_id = any (fn_espacios_usuario_actual()))
);
create policy deuda_amortizacion_versiones_update on deuda_amortizacion_versiones for update
  using (exists (select 1 from deudas d where d.id = deuda_id and d.espacio_id = any (fn_espacios_usuario_actual())))
  with check (exists (select 1 from deudas d where d.id = deuda_id and d.espacio_id = any (fn_espacios_usuario_actual())));

alter table deuda_amortizacion_cuotas enable row level security;
create policy deuda_amortizacion_cuotas_select on deuda_amortizacion_cuotas for select using (
  exists (
    select 1 from deuda_amortizacion_versiones v join deudas d on d.id = v.deuda_id
    where v.id = version_id and d.espacio_id = any (fn_espacios_usuario_actual())
  )
);
create policy deuda_amortizacion_cuotas_insert on deuda_amortizacion_cuotas for insert with check (
  exists (
    select 1 from deuda_amortizacion_versiones v join deudas d on d.id = v.deuda_id
    where v.id = version_id and d.espacio_id = any (fn_espacios_usuario_actual())
  )
);
create policy deuda_amortizacion_cuotas_update on deuda_amortizacion_cuotas for update
  using (exists (
    select 1 from deuda_amortizacion_versiones v join deudas d on d.id = v.deuda_id
    where v.id = version_id and d.espacio_id = any (fn_espacios_usuario_actual())
  ))
  with check (exists (
    select 1 from deuda_amortizacion_versiones v join deudas d on d.id = v.deuda_id
    where v.id = version_id and d.espacio_id = any (fn_espacios_usuario_actual())
  ));

alter table deuda_abonos_capital enable row level security;
create policy deuda_abonos_capital_select on deuda_abonos_capital for select using (
  exists (select 1 from deudas d where d.id = deuda_id and d.espacio_id = any (fn_espacios_usuario_actual()))
);
create policy deuda_abonos_capital_insert on deuda_abonos_capital for insert with check (
  exists (select 1 from deudas d where d.id = deuda_id and d.espacio_id = any (fn_espacios_usuario_actual()))
);
create policy deuda_abonos_capital_update on deuda_abonos_capital for update
  using (exists (select 1 from deudas d where d.id = deuda_id and d.espacio_id = any (fn_espacios_usuario_actual())))
  with check (exists (select 1 from deudas d where d.id = deuda_id and d.espacio_id = any (fn_espacios_usuario_actual())));
