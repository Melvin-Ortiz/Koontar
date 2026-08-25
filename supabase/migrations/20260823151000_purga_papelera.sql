-- Purga automática de la papelera (§5.19).
--
-- La papelera existía desde la sesión de edición/anulación, pero los "30 días"
-- que documentaba la interfaz no los ejecutaba nadie: un movimiento anulado se
-- quedaba ahí para siempre. Esto es lo que faltaba.
--
-- ── Sobre la regla "soft delete universal — nunca DELETE" ────────────────
--
-- Esta migración introduce la ÚNICA excepción del proyecto, y a propósito:
--
--   * La regla existe para que ninguna acción del usuario destruya datos sin
--     que se pueda deshacer. La papelera es precisamente el mecanismo de
--     deshacer; una papelera que nunca se vacía no es una papelera, es una
--     tabla que crece sin fin.
--   * La purga NO es silenciosa: antes de borrar deja constancia en
--     `bitacora_cambios` con la fila completa en `valores_anteriores`. Si algún
--     día hay que responder "¿qué había ahí?", la respuesta existe.
--   * Solo alcanza a filas que YA estaban anuladas y que llevan más del plazo
--     de retención así. Un movimiento activo es inalcanzable para esta función.
--
-- ── Sobre el plazo ───────────────────────────────────────────────────────
--
-- 30 días es el valor por defecto del catálogo, no un número mágico: cada
-- espacio puede sobreescribirlo en `parametros_espacio`, igual que cualquier
-- otro umbral del sistema. Un espacio con 0 días desactiva el periodo de
-- gracia; uno con 3650 conserva la papelera diez años.

insert into parametros_catalogo (clave, etiqueta, descripcion, tipo_dato, valor_default, modulo, unidad)
values (
  'papelera.dias_retencion',
  'Días en la papelera antes del borrado definitivo',
  'Un movimiento anulado se borra definitivamente tras este número de días. La app avisa del plazo en la papelera.',
  'entero',
  '30'::jsonb,
  'movimientos',
  'días'
)
on conflict (clave) do nothing;

-- Resuelve el parámetro con la misma precedencia que el resto del sistema:
-- override activo del espacio, si no el default del catálogo global.
create or replace function fn_dias_retencion_papelera(p_espacio_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select (pe.valor #>> '{}')::integer
       from parametros_espacio pe
      where pe.espacio_id = p_espacio_id
        and pe.parametro_clave = 'papelera.dias_retencion'
        and pe.estado = 'activo'),
    (select (pc.valor_default #>> '{}')::integer
       from parametros_catalogo pc
      where pc.clave = 'papelera.dias_retencion'),
    30
  );
$$;

comment on function fn_dias_retencion_papelera(uuid) is
  'Días de retención de la papelera para un espacio: override activo, si no el default del catálogo.';

/**
 * Borra definitivamente los movimientos anulados que superaron el plazo.
 *
 * Devuelve cuántas filas purgó, para que el trabajo programado deje un número
 * en el log en vez de un "ok" mudo.
 *
 * Un movimiento dentro de un periodo CERRADO nunca se purga, aunque haya
 * expirado: el cierre archivó un snapshot de patrimonio y KPIs calculado sobre
 * ese estado, y borrar filas por debajo dejaría el snapshot sin poder
 * reconstruirse ni auditarse. Es la misma regla que ya impide editar o anular
 * dentro de un periodo cerrado (20260823093000).
 */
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
  'Borra definitivamente los movimientos anulados fuera de plazo, dejando constancia en bitacora_cambios. Lo invoca el trabajo diario de pg_cron.';

-- Nadie más que el planificador debe poder invocarla: es la única función del
-- sistema que borra de verdad.
revoke execute on function fn_purgar_papelera() from public, anon, authenticated;

-- ── Programación diaria ──────────────────────────────────────────────────
--
-- 03:15 UTC = 23:15 en República Dominicana (UTC-4, sin horario de verano).
-- Se elige una hora de baja actividad y un minuto que no sea :00, para no
-- coincidir con la avalancha de trabajos que todo el mundo programa en punto.
create extension if not exists pg_cron;

do $$
begin
  -- `schedule` falla si el trabajo ya existe; desprogramar primero hace la
  -- migración reejecutable sin dejar duplicados.
  perform cron.unschedule('purgar-papelera-koontar')
  where exists (select 1 from cron.job where jobname = 'purgar-papelera-koontar');

  perform cron.schedule(
    'purgar-papelera-koontar',
    '15 3 * * *',
    $cron$select public.fn_purgar_papelera()$cron$
  );
exception
  when insufficient_privilege or undefined_table then
    -- En un Postgres local sin pg_cron (o sin permisos para programar), la
    -- migración no debe reventar: el resto —la función y el parámetro— sí
    -- queda instalado y se puede invocar a mano.
    raise notice 'pg_cron no disponible: fn_purgar_papelera() queda sin programar.';
end;
$$;
