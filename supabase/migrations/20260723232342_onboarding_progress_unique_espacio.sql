-- Fix: guardarPasoOnboarding() hacía .upsert() sin onConflict, y
-- onboarding_progress no tenía UNIQUE sobre espacio_id (solo PK en id) --
-- cada paso del wizard insertaba una fila NUEVA en vez de actualizar la
-- existente. Confirmado en vivo y en datos reales de producción: 2-3 filas
-- por espacio. Consecuencia real: app/onboarding/page.tsx usa
-- .maybeSingle() para leer el progreso al volver -- con 2+ filas, Postgrest
-- devuelve error "multiple rows returned", data llega null, y el usuario se
-- resetea a la pantalla 2 cada vez que regresa, perdiendo el avance real.
--
-- Deduplicar antes de poner el UNIQUE: nos quedamos con la fila más
-- reciente (last_updated desc, id desc para desempatar) por espacio_id --
-- es la que refleja el paso más avanzado alcanzado.

WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (
    PARTITION BY espacio_id
    ORDER BY last_updated DESC NULLS LAST, id DESC
  ) AS rn
  FROM onboarding_progress
)
DELETE FROM onboarding_progress
WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

ALTER TABLE onboarding_progress
  ADD CONSTRAINT onboarding_progress_espacio_id_key UNIQUE (espacio_id);
