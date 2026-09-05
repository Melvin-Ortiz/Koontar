-- La purga de la papelera revienta en cuanto un movimiento purgable tenga un
-- adjunto. Y arrastra a todos los demás.
--
-- ── El fallo ─────────────────────────────────────────────────────────────
--
-- `movimiento_adjuntos.movimiento_id` referencia `movimientos(id)` sin cláusula
-- `on delete` (20260823152000, línea 24), así que el comportamiento es
-- `no action`. `fn_purgar_papelera` hace un `delete from movimientos`, y con
-- un solo adjunto colgando devuelve:
--
--     23503: update or delete on table "movimientos" violates foreign key
--            constraint "movimiento_adjuntos_movimiento_id_fkey"
--
-- Medido: se sembró un movimiento anulado hace 400 días con un adjunto y la
-- función falló entera.
--
-- Lo grave no es que no purgue ese movimiento: es que la purga es **una sola
-- sentencia**. Un movimiento con adjunto en un espacio cualquiera aborta la
-- transacción completa y **ningún** movimiento se purga esa noche, en ningún
-- espacio. Y a la noche siguiente igual, para siempre, porque la fila que
-- envenena la sentencia no se va sola.
--
-- Hoy el trabajo reporta `succeeded` porque no hay nada que purgar. Empieza a
-- fallar 30 días después del primer usuario real que borre un movimiento con
-- una foto de un recibo. Es el mismo patrón que el resto de esta fase: verde
-- hasta que existan datos de verdad.
--
-- ── Por qué NO se pone `on delete cascade` ───────────────────────────────
--
-- Sería una línea y resolvería el 23503. También destruiría la fila del
-- adjunto sin dejar constancia en `bitacora_cambios` —al contrario que el
-- movimiento, que sí se audita antes de borrarse— y, peor, perdería la `ruta`:
-- el único dato que dice qué bytes hay que borrar del bucket. El resultado
-- sería una purga que funciona y deja archivos huérfanos imposibles de
-- encontrar. Cambiar un fallo ruidoso por uno silencioso es un mal negocio.
--
-- ── El diseño: purga en dos tiempos, sin cola ────────────────────────────
--
--   03:10  fn/Edge `purgar-adjuntos`  borra los BYTES y luego las FILAS
--   03:15  fn_purgar_papelera         purga los movimientos que ya no tienen
--                                     adjuntos colgando
--
-- El estado vive en los propios datos (`movimientos.estado` + `fecha_estado`),
-- no en una tabla-cola: §7.5 del documento maestro las prohíbe, y una cola con
-- un solo consumidor es una tabla con un bucle. Los dos pasos son idempotentes
-- y el orden entre ellos no es crítico — si el de las 03:10 no corre, el de
-- las 03:15 simplemente deja ese movimiento para mañana.
--
-- Degradación mientras la Edge Function no esté desplegada: los movimientos
-- CON adjunto se quedan en la papelera en vez de purgarse. Son visibles, el
-- usuario puede verlos, y nada falla. Es estrictamente mejor que hoy, donde
-- ese mismo caso tumba la purga de todo el mundo.

-- ── 1. La purga de movimientos deja de envenenarse ───────────────────────

create or replace function fn_purgar_papelera()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purgados integer := 0;
begin
  with expirados as (
    select m.*
    from movimientos m
    where m.estado = 'anulado'
      and m.fecha_estado is not null
      and m.fecha_estado < now() - (fn_dias_retencion_papelera(m.espacio_id) || ' days')::interval
      -- Nunca dentro de un periodo cerrado: el snapshot de ese periodo se
      -- calculó contando con estas filas.
      and not exists (
        select 1 from periodos_cierre pc
        where pc.espacio_id = m.espacio_id
          and pc.estado_cierre = 'cerrado'
          and m.fecha >= pc.fecha_inicio
          and m.fecha <= pc.fecha_fin
      )
      -- Ni con adjuntos colgando. La FK lo impediría de todos modos, pero
      -- lanzando un 23503 que aborta la sentencia entera; excluirlos aquí
      -- convierte "la purga falla para todos" en "este movimiento espera a que
      -- `purgar-adjuntos` se lleve sus archivos". La condición mira CUALQUIER
      -- fila, no solo las activas: la restricción es estructural y el `estado`
      -- de la fila le da igual.
      and not exists (
        select 1 from movimiento_adjuntos ma where ma.movimiento_id = m.id
      )
  ),
  auditados as (
    insert into bitacora_cambios (
      espacio_id, tabla_afectada, registro_id, operacion,
      valores_anteriores, usuario_id, motivo
    )
    select
      e.espacio_id,
      'movimientos',
      e.id,
      'anular',
      to_jsonb(e),
      null, -- la purga la ejecuta el planificador, no una persona
      'Purga automática de la papelera tras '
        || fn_dias_retencion_papelera(e.espacio_id) || ' días'
    from expirados e
    returning registro_id
  )
  delete from movimientos m
  using auditados a
  where m.id = a.registro_id;

  get diagnostics v_purgados = row_count;
  return v_purgados;
end;
$$;

comment on function fn_purgar_papelera() is
  'Borra definitivamente los movimientos anulados fuera de plazo, dejando constancia en bitacora_cambios. Omite los que aún tienen adjuntos: de esos se ocupa purgar-adjuntos primero. Lo invoca el trabajo diario de pg_cron.';

revoke execute on function fn_purgar_papelera() from public, anon, authenticated;

-- ── 2. Qué adjuntos toca purgar ──────────────────────────────────────────

/**
 * Adjuntos cuyos bytes deben desaparecer del bucket.
 *
 * Dos orígenes, y los dos importan:
 *
 *   a) El adjunto está anulado (el usuario pulsó "quitar") y ya pasó el plazo.
 *      Sus bytes YA se borraron en el momento de quitarlo; esto recoge los que
 *      quedaron atrás de antes de que existiera la policy de delete
 *      (20260905000000). Sin esta rama, todo archivo "quitado" en la vida
 *      anterior del sistema seguiría almacenado para siempre.
 *
 *   b) El movimiento entero está anulado y fuera de plazo. Sus adjuntos se van
 *      con él.
 *
 * Nunca dentro de un periodo cerrado, por la misma razón que los movimientos.
 */
create or replace function fn_adjuntos_purgables()
returns table (id uuid, espacio_id uuid, ruta text)
language sql
stable
security definer
set search_path = public
as $$
  select ma.id, ma.espacio_id, ma.ruta
  from movimiento_adjuntos ma
  join movimientos m on m.id = ma.movimiento_id
  where
    (
      (ma.estado = 'anulado'
        and ma.fecha_estado is not null
        and ma.fecha_estado < now() - (fn_dias_retencion_papelera(ma.espacio_id) || ' days')::interval)
      or
      (m.estado = 'anulado'
        and m.fecha_estado is not null
        and m.fecha_estado < now() - (fn_dias_retencion_papelera(m.espacio_id) || ' days')::interval)
    )
    and not exists (
      select 1 from periodos_cierre pc
      where pc.espacio_id = m.espacio_id
        and pc.estado_cierre = 'cerrado'
        and m.fecha >= pc.fecha_inicio
        and m.fecha <= pc.fecha_fin
    );
$$;

comment on function fn_adjuntos_purgables() is
  'Adjuntos cuyos bytes deben borrarse del bucket: los quitados fuera de plazo y los de movimientos purgables. Los lee la Edge Function purgar-adjuntos.';

revoke execute on function fn_adjuntos_purgables() from public, anon, authenticated;

/**
 * Borra las FILAS de los adjuntos cuyos bytes ya se destruyeron.
 *
 * La llama `purgar-adjuntos` DESPUÉS de comprobar que el bucket ya no los
 * tiene. El orden es deliberado: al revés, un fallo entre ambos pasos dejaría
 * archivos sin ninguna fila que los nombre — imposibles de encontrar y de
 * borrar. Con este orden, un fallo deja la fila apuntando a bytes ausentes,
 * que la interfaz ya sabe manejar y la corrida siguiente vuelve a intentar.
 *
 * Audita antes de borrar, igual que la purga de movimientos: es la única otra
 * función del sistema que borra de verdad.
 */
create or replace function fn_purgar_adjuntos_confirmado(p_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purgados integer := 0;
begin
  if p_ids is null or array_length(p_ids, 1) is null then
    return 0;
  end if;

  with objetivo as (
    select ma.* from movimiento_adjuntos ma where ma.id = any (p_ids)
  ),
  auditados as (
    insert into bitacora_cambios (
      espacio_id, tabla_afectada, registro_id, operacion,
      valores_anteriores, usuario_id, motivo
    )
    select o.espacio_id, 'movimiento_adjuntos', o.id, 'anular', to_jsonb(o), null,
           'Purga automática de adjuntos: los bytes ya se borraron del bucket'
    from objetivo o
    returning registro_id
  )
  delete from movimiento_adjuntos ma
  using auditados a
  where ma.id = a.registro_id;

  get diagnostics v_purgados = row_count;
  return v_purgados;
end;
$$;

comment on function fn_purgar_adjuntos_confirmado(uuid[]) is
  'Borra las filas de los adjuntos cuyos bytes ya no están en el bucket, dejando constancia en bitacora_cambios.';

revoke execute on function fn_purgar_adjuntos_confirmado(uuid[]) from public, anon, authenticated;

-- ── 3. Invocación de la Edge Function ────────────────────────────────────
--
-- Misma forma que `fn_despachar_alertas` (20260823155000) y los mismos
-- secretos de Vault: no añade configuración nueva, se engancha a la que ya hay
-- que hacer. Sin secretos, registra un aviso y sale — y entonces los
-- movimientos con adjunto sencillamente se quedan en la papelera.

create or replace function fn_purgar_adjuntos()
returns void
language plpgsql
security definer
set search_path = public, vault, extensions
as $$
declare
  v_clave text;
  v_url text;
begin
  select decrypted_secret into v_clave
  from vault.decrypted_secrets where name = 'service_role_key';

  select decrypted_secret into v_url
  from vault.decrypted_secrets where name = 'url_proyecto';

  if v_clave is null or v_url is null then
    raise notice 'Purga de adjuntos sin configurar: faltan los secretos en Vault.';
    return;
  end if;

  perform net.http_post(
    url := v_url || '/functions/v1/purgar-adjuntos',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_clave
    ),
    body := '{}'::jsonb
  );
end;
$$;

comment on function fn_purgar_adjuntos() is
  'Invoca la Edge Function purgar-adjuntos con la service_role guardada en Vault. No-op si los secretos no existen.';

revoke execute on function fn_purgar_adjuntos() from public, anon, authenticated;

-- 03:10 UTC = 23:10 en RD. Cinco minutos antes que la purga de la papelera,
-- para que los movimientos que hoy se quedan sin adjuntos se purguen esta
-- misma noche y no la siguiente.
select cron.schedule(
  'purgar-adjuntos-koontar',
  '10 3 * * *',
  $cron$ select public.fn_purgar_adjuntos() $cron$
);
