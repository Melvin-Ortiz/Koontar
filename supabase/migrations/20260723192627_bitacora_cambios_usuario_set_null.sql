-- Fix: eliminarCuentaAction (configuracion/actions.ts) anula el espacio y la
-- membresía del usuario y luego elimina su identidad de Auth vía Admin API.
-- Ese último paso fallaba (500 de GoTrue / FK violation si se hace por SQL
-- directo) para cualquier usuario que alguna vez disparara el trigger de
-- auditoría genérico (fn_bitacora_registrar, 0015_auditoria_cierres.sql) --
-- es decir, cualquiera que haya editado un movimiento, cuenta, deuda, meta,
-- presupuesto, línea de presupuesto o tarjeta: bitacora_cambios.usuario_id
-- referenciaba auth.users(id) sin ON DELETE, bloqueando el borrado.
--
-- La bitácora (el QUÉ cambió y CUÁNDO) debe sobrevivir -- es auditoría
-- (documento maestro 5.19). Lo que deja de tener sentido al borrarse la
-- identidad es el QUIÉN: se pone en null, nunca se borra la fila de
-- auditoría ni se bloquea la eliminación de la cuenta.
alter table bitacora_cambios
  drop constraint bitacora_cambios_usuario_id_fkey;

alter table bitacora_cambios
  add constraint bitacora_cambios_usuario_id_fkey
  foreign key (usuario_id) references auth.users(id) on delete set null;
