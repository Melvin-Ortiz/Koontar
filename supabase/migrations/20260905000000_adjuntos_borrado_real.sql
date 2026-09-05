-- "Quitar adjunto" nunca borraba los bytes.
--
-- ── El fallo ─────────────────────────────────────────────────────────────
--
-- `20260823152000_adjuntos_storage.sql` creó tres policies sobre
-- `storage.objects` para el bucket `adjuntos`: leer (select), subir (insert) y
-- actualizar (update). **Ninguna de delete.** Y `eliminarAdjunto()` en
-- `src/lib/queries/adjuntos.ts` llama a `storage.remove()`.
--
-- Con RLS activa y sin policy de delete, la petición no borra nada — y no
-- falla. Medido contra la base real, subiendo un PNG y borrándolo como usuario
-- autenticado:
--
--     remove() error: ninguno
--     remove() data : []
--     >>> EL ARCHIVO SIGUE EN EL BUCKET
--
-- El `data: []` es la única señal, y el código no la miraba. El comentario de
-- aquella función anticipaba "un huérfano ocasional si el borrado de los bytes
-- falla"; la tasa real era del 100%. `qa:adjuntos` pasaba sus 13
-- comprobaciones porque ninguna borra nada.
--
-- ── Por qué esto es un DELETE de verdad y no rompe la regla del proyecto ──
--
-- "Soft delete universal — nunca DELETE" protege los DATOS del usuario para
-- que ninguna acción sea irreversible sin que quede rastro. Aquí:
--
--   * La fila de `movimiento_adjuntos` NO se borra: pasa a `estado='anulado'`
--     con su motivo, y conserva nombre, ruta, tamaño y quién lo subió. El
--     rastro de que existió un adjunto sobrevive entero.
--   * Lo que se destruye son los BYTES, y destruirlos es justamente lo que el
--     usuario pidió. Un recibo que el usuario quitó y que sigue almacenado no
--     es una garantía de integridad: es un problema de privacidad.
--
-- Es la misma excepción, y por la misma razón, que la purga de la papelera de
-- `20260823151000`.
--
-- ── Alcance de la policy ─────────────────────────────────────────────────
--
-- Idéntico al de las otras tres: la primera carpeta de la ruta es el
-- `espacio_id`, y tiene que estar entre los espacios del usuario. Un usuario
-- no puede borrar los adjuntos de un espacio ajeno aunque adivine la ruta.

drop policy if exists adjuntos_borrar on storage.objects;
create policy adjuntos_borrar on storage.objects for delete to authenticated
  using (
    bucket_id = 'adjuntos'
    and (storage.foldername(name))[1] = any (
      array(select e::text from unnest(fn_espacios_usuario_actual()) e))
  );

comment on policy adjuntos_borrar on storage.objects is
  'Permite al usuario borrar los bytes de un adjunto de SU espacio. La fila de movimiento_adjuntos se conserva anulada: se destruye el archivo, no el rastro.';
