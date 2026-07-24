-- Fase 5 (cont.) — bloqueo de edición/anulación en periodo cerrado a nivel BD
-- Ref: documento-maestro-diseno.md 5.19 ("editar un periodo cerrado exige
-- reabrirlo explícitamente").
--
-- Hallazgo: la policy RLS de `movimientos_update` (0006_movimientos.sql) solo
-- valida `espacio_id` -- no sabe nada de `periodos_cierre`. La server action
-- (editarMovimientoAction/anularMovimientoAction) ya valida esto en la capa
-- de aplicación, pero un cliente que llame a PostgREST directamente (saltando
-- la Server Action) podría editar o anular un movimiento dentro de un periodo
-- ya cerrado sin que nada en la base de datos lo impida. Mismo principio que
-- el resto del esquema ("RLS desde la primera tabla" + "resolver en la BD
-- cuando sea posible, no en el cliente"): se cierra aquí, no solo en el cliente.
--
-- Se revisa tanto `old.fecha` (no tocar un movimiento que ya vive en un
-- periodo cerrado) como `new.fecha` (no mover un movimiento HACIA un periodo
-- cerrado), igual que valida la server action.

create or replace function fn_movimientos_bloquear_periodo_cerrado()
returns trigger
language plpgsql
as $$
begin
  if exists (
    select 1 from periodos_cierre pc
    where pc.espacio_id = old.espacio_id
      and pc.estado_cierre = 'cerrado'
      and pc.estado = 'activo'
      and (old.fecha::date between pc.fecha_inicio and pc.fecha_fin
           or new.fecha::date between pc.fecha_inicio and pc.fecha_fin)
  ) then
    raise exception 'No se puede editar ni anular un movimiento dentro de un periodo ya cerrado. Reabre el periodo primero.'
      using errcode = '23514'; -- check_violation: el mismo código que un CHECK, mensaje reconocible por la app
  end if;
  return new;
end;
$$;

create trigger trg_movimientos_bloquear_periodo_cerrado
  before update on movimientos
  for each row execute function fn_movimientos_bloquear_periodo_cerrado();
