-- Cierra un agujero de integridad en el cierre de periodo.
--
-- `trg_movimientos_bloquear_periodo_cerrado` se creó en
-- 20260723234000 como BEFORE UPDATE, así que impedía EDITAR o ANULAR un
-- movimiento dentro de un periodo cerrado, pero no impedía INSERTAR uno nuevo
-- con fecha dentro de ese periodo.
--
-- Por qué importa: al cerrar un mes se graba un snapshot inmutable en
-- `patrimonio_snapshots` y `kpi_valores_snapshot` (§5.10.2, sin policy de
-- UPDATE a propósito). Un movimiento insertado después con fecha de ese mes
-- cambia los saldos y los agregados, pero NO el snapshot: el periodo cerrado
-- pasa a contradecir a los datos que dice resumir, y nada avisa.
--
-- Detectado por `scripts/qa/crud-modulos.cjs`: el periodo se cerraba y el
-- INSERT con fecha dentro se aceptaba sin error.
--
-- La regla queda igual para los tres casos: para tocar un periodo cerrado hay
-- que reabrirlo primero.

create or replace function fn_movimientos_bloquear_periodo_cerrado()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  -- En INSERT no hay `old`; en DELETE no hay `new`. Se normalizan aquí para
  -- que la comprobación de abajo sea una sola, y no tres copias divergentes.
  v_espacio_id uuid := coalesce(new.espacio_id, old.espacio_id);
  v_fecha_nueva date := new.fecha::date;
  v_fecha_vieja date := old.fecha::date;
begin
  if exists (
    select 1 from periodos_cierre pc
    where pc.espacio_id = v_espacio_id
      and pc.estado_cierre = 'cerrado'
      and pc.estado = 'activo'
      and (v_fecha_vieja between pc.fecha_inicio and pc.fecha_fin
           or v_fecha_nueva between pc.fecha_inicio and pc.fecha_fin)
  ) then
    raise exception
      'No se puede registrar, editar ni anular un movimiento dentro de un periodo ya cerrado. Reabre el periodo primero.'
      using errcode = '23514'; -- check_violation: mismo código que un CHECK, reconocible por la app
  end if;

  return new;
end;
$$;

-- El trigger se recrea para cubrir también INSERT.
drop trigger if exists trg_movimientos_bloquear_periodo_cerrado on movimientos;

create trigger trg_movimientos_bloquear_periodo_cerrado
  before insert or update on movimientos
  for each row
  execute function fn_movimientos_bloquear_periodo_cerrado();
