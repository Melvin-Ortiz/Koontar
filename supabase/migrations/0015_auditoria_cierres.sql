-- Fase 3 — Auditoría y cierres mensuales
-- Ref: documento-maestro-diseno.md 5.19.
--
-- Decisión de modelado: `bitacora_cambios` es UNA tabla polimórfica
-- (tabla_afectada + registro_id + jsonb antes/después) vía trigger genérico,
-- no una tabla de auditoría por entidad — el documento pide auditoría
-- universal (5.19, conclusión #11 sección 6); 20+ tablas paralelas sería
-- sobre-ingeniería para el mismo resultado.
--
-- Alcance de esta migración: el trigger genérico se conecta a las tablas
-- donde una edición importa más para el usuario (movimientos, cuentas,
-- deudas, objetivos_ahorro, presupuestos, presupuesto_lineas,
-- tarjetas_credito) — extenderlo a una tabla más es mecánico (una línea
-- `create trigger ... execute function fn_bitacora_registrar()`), documentado
-- aquí para no repetirlo 20 veces sin necesidad real todavía (7.5).

create table periodos_cierre (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  fecha_inicio date not null,
  fecha_fin date not null,
  tipo text not null default 'mensual',
  estado_cierre estado_periodo_cierre not null default 'abierto',
  fecha_cierre timestamptz,
  reabierto boolean not null default false,
  motivo_reapertura text,
  estado estado_registro not null default 'activo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_periodos_cierre_fechas check (fecha_fin >= fecha_inicio),
  unique (espacio_id, fecha_inicio, fecha_fin)
);

create index idx_periodos_cierre_espacio on periodos_cierre(espacio_id, fecha_inicio desc);

-- Cierra las FKs que 0013 y 0014 dejaron abiertas.
alter table patrimonio_snapshots
  add constraint patrimonio_snapshots_cierre_mensual_id_fkey foreign key (cierre_mensual_id) references periodos_cierre(id);
alter table kpi_valores_snapshot
  add constraint kpi_valores_snapshot_cierre_mensual_id_fkey foreign key (cierre_mensual_id) references periodos_cierre(id);

create trigger trg_periodos_cierre_updated_at before update on periodos_cierre for each row execute function fn_set_updated_at();

-- Bitácora de cambios: quién/qué/cuándo, valores antes/después. `security
-- definer` porque inserta en una tabla distinta a la que dispara el trigger.
create table bitacora_cambios (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  tabla_afectada text not null,
  registro_id uuid not null,
  operacion operacion_bitacora not null,
  valores_anteriores jsonb,
  valores_nuevos jsonb,
  usuario_id uuid references auth.users(id),
  fecha timestamptz not null default now(),
  motivo text
);

create index idx_bitacora_cambios_registro on bitacora_cambios(tabla_afectada, registro_id, fecha desc);
create index idx_bitacora_cambios_espacio on bitacora_cambios(espacio_id, fecha desc);

create or replace function fn_bitacora_registrar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_operacion operacion_bitacora;
begin
  if old.estado is distinct from new.estado then
    v_operacion := case new.estado
      when 'anulado' then 'anular'
      when 'archivado' then 'archivar'
      when 'activo' then 'reabrir'
      else 'update'
    end;
  else
    v_operacion := 'update';
  end if;

  insert into bitacora_cambios (espacio_id, tabla_afectada, registro_id, operacion, valores_anteriores, valores_nuevos, usuario_id, motivo)
  values (new.espacio_id, TG_TABLE_NAME, new.id, v_operacion, to_jsonb(old), to_jsonb(new), auth.uid(), new.motivo_estado);

  return new;
end;
$$;

create trigger trg_bitacora_movimientos after update on movimientos for each row execute function fn_bitacora_registrar();
create trigger trg_bitacora_cuentas after update on cuentas for each row execute function fn_bitacora_registrar();
create trigger trg_bitacora_deudas after update on deudas for each row execute function fn_bitacora_registrar();
create trigger trg_bitacora_objetivos_ahorro after update on objetivos_ahorro for each row execute function fn_bitacora_registrar();
create trigger trg_bitacora_presupuestos after update on presupuestos for each row execute function fn_bitacora_registrar();
create trigger trg_bitacora_presupuesto_lineas after update on presupuesto_lineas for each row execute function fn_bitacora_registrar();
create trigger trg_bitacora_tarjetas_credito after update on tarjetas_credito for each row execute function fn_bitacora_registrar();

-- RLS
alter table periodos_cierre enable row level security;
create policy periodos_cierre_select on periodos_cierre for select using (espacio_id = any (fn_espacios_usuario_actual()));
create policy periodos_cierre_insert on periodos_cierre for insert with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy periodos_cierre_update on periodos_cierre for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));

alter table bitacora_cambios enable row level security;
create policy bitacora_cambios_select on bitacora_cambios for select using (espacio_id = any (fn_espacios_usuario_actual()));
-- sin policy de insert/update para el cliente: solo el trigger (security
-- definer) escribe aquí. La bitácora es de solo lectura desde la aplicación.
