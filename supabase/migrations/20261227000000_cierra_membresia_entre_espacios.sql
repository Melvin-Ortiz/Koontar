-- Cierra el acceso entre espacios por la tabla de membresías.
--
-- Problema: la policy de insert de `espacio_miembros` solo exigía
-- `usuario_id = auth.uid()`, sin mirar `espacio_id`. Cualquier usuario
-- autenticado podía insertarse como propietario en el espacio de otro y, a
-- partir de ahí, leer y modificar todo su dinero. La policy de update tenía el
-- mismo hueco: bastaba con cambiar `espacio_id` en la fila propia.
--
-- La membresía del propietario la crea `fn_handle_new_user` (security definer)
-- al registrarse, así que el cliente nunca necesita insertar membresías. El
-- modo familiar, cuando exista, invitará por una función del servidor.
--
-- Lo mismo pasaba con `suscripciones_push`: el update permitía mover un
-- dispositivo a un espacio ajeno y recibir sus avisos.

-- 1. Nadie inserta membresías desde el cliente.
drop policy if exists espacio_miembros_insert on espacio_miembros;
revoke insert on espacio_miembros from anon, authenticated;

-- 2. El update de la fila propia solo puede tocar el estado (lo usa el
--    borrado de cuenta). espacio_id, usuario_id y rol quedan fuera.
revoke update on espacio_miembros from anon, authenticated;
grant update (estado, fecha_estado, motivo_estado) on espacio_miembros to authenticated;

-- 3. Un dispositivo solo puede quedar en un espacio del que el usuario es miembro.
drop policy if exists suscripciones_push_update on suscripciones_push;
create policy suscripciones_push_update on suscripciones_push for update
  using (usuario_id = auth.uid())
  with check (usuario_id = auth.uid() and espacio_id = any (fn_espacios_usuario_actual()));
