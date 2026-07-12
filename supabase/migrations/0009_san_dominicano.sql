-- Fase 3 — San dominicano (ROSCA)
-- Ref: documento-maestro-diseno.md 5.3 (tabla de métodos de ahorro), última fila.
--
-- Decisión de modelado: no se fusiona en `objetivos_ahorro` — su forma (N
-- turnos, una cuota fija recurrente, un cobro grande en el turno propio) no
-- encaja sin gimnasia de CHECKs en la entidad de metas; tablas propias.

create table sanes (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  nombre text not null,
  monto_cuota numeric(14,2) not null check (monto_cuota > 0),
  periodicidad periodo_presupuesto not null default 'mensual',
  numero_participantes int not null check (numero_participantes > 0),
  mi_turno_numero int not null check (mi_turno_numero > 0),
  cuenta_para_cuotas_id uuid references cuentas(id),
  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_sanes_turno_valido check (mi_turno_numero <= numero_participantes)
);

create index idx_sanes_espacio on sanes(espacio_id) where estado = 'activo';

-- Las cuotas salen como transferencia a "San" (activo por cobrar); en el
-- turno propio entra el pozo completo — cada turno referencia el movimiento
-- que lo registró (cuota pagada o pozo recibido) cuando aplica.
create table san_turnos (
  id uuid primary key default gen_random_uuid(),
  san_id uuid not null references sanes(id),
  numero_turno int not null,
  fecha_estimada date,
  participante text,
  recibido boolean not null default false,
  movimiento_id uuid references movimientos(id),
  estado estado_registro not null default 'activo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (san_id, numero_turno)
);

create trigger trg_sanes_updated_at before update on sanes for each row execute function fn_set_updated_at();
create trigger trg_san_turnos_updated_at before update on san_turnos for each row execute function fn_set_updated_at();

-- RLS
alter table sanes enable row level security;
create policy sanes_select on sanes for select using (espacio_id = any (fn_espacios_usuario_actual()));
create policy sanes_insert on sanes for insert with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy sanes_update on sanes for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));

alter table san_turnos enable row level security;
create policy san_turnos_select on san_turnos for select using (
  exists (select 1 from sanes s where s.id = san_id and s.espacio_id = any (fn_espacios_usuario_actual()))
);
create policy san_turnos_insert on san_turnos for insert with check (
  exists (select 1 from sanes s where s.id = san_id and s.espacio_id = any (fn_espacios_usuario_actual()))
);
create policy san_turnos_update on san_turnos for update
  using (exists (select 1 from sanes s where s.id = san_id and s.espacio_id = any (fn_espacios_usuario_actual())))
  with check (exists (select 1 from sanes s where s.id = san_id and s.espacio_id = any (fn_espacios_usuario_actual())));
