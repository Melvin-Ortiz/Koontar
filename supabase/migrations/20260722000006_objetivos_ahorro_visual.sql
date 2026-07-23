-- Fix: el formulario de crear/editar meta captura ícono, color, categoría e
-- imagen de portada, pero objetivos_ahorro nunca tuvo esas columnas -- el
-- formulario era un simulacro (console.log, nunca insertaba nada real).

ALTER TABLE objetivos_ahorro
  ADD COLUMN IF NOT EXISTS icono TEXT NOT NULL DEFAULT 'Target',
  ADD COLUMN IF NOT EXISTS color TEXT NOT NULL DEFAULT 'chart-1',
  ADD COLUMN IF NOT EXISTS categoria TEXT,
  ADD COLUMN IF NOT EXISTS imagen_id TEXT,
  ADD COLUMN IF NOT EXISTS aporte_mensual_sugerido NUMERIC(14,2);
