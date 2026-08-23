-- Repara "Eliminar mi cuenta", que estaba roto en producción.
--
-- Síntoma: `eliminarCuentaAction` completaba sus pasos 2 y 3 (anular el espacio
-- y anular la membresía) y luego fallaba en el paso 4 con un HTTP 500 opaco de
-- GoTrue. El usuario veía un error y su cuenta NO se borraba nunca.
--
-- Causa: `espacio_miembros.usuario_id` referencia `auth.users(id)` con ON
-- DELETE NO ACTION. Como el proyecto usa soft delete universal, "anular la
-- membresía" solo pone `estado='anulado'` — la FILA SIGUE EXISTIENDO, así que
-- la FK bloquea el borrado de la identidad. El error llega como 500 sin cuerpo
-- porque la violación ocurre dentro de la API de Auth, no en una consulta
-- nuestra, y por eso ninguna prueba de la aplicación lo veía.
--
-- Es el mismo patrón que ya se corrigió para `bitacora_cambios.usuario_id` en
-- 20260723192627, donde se eligió SET NULL. Aquí se hace igual, por coherencia
-- y porque conserva el rastro de la membresía:
--   · La fila sobrevive como lápida, con `estado='anulado'` y sin apuntar a un
--     usuario que ya no existe.
--   · Las policies de RLS filtran por `usuario_id = auth.uid()`, y NULL nunca
--     iguala a nada, así que la fila queda invisible para todos — que es
--     justamente lo que se quiere una vez borrada la cuenta.
--   · `UNIQUE (espacio_id, usuario_id)` sigue siendo válido: en Postgres los
--     NULL no colisionan entre sí, así que varias cuentas eliminadas del mismo
--     espacio conviven sin problema.
--
-- Detectado por `scripts/qa/crud-modulos.cjs`, replicando la secuencia exacta
-- de `eliminarCuentaAction` contra la base real.

alter table espacio_miembros
  alter column usuario_id drop not null;

alter table espacio_miembros
  drop constraint espacio_miembros_usuario_id_fkey;

alter table espacio_miembros
  add constraint espacio_miembros_usuario_id_fkey
  foreign key (usuario_id) references auth.users(id) on delete set null;
