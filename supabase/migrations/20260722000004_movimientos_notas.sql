-- Fix: el formulario de registrar movimiento captura "Notas y detalles" pero
-- la columna nunca existió en movimientos -- el texto se perdía en silencio.

ALTER TABLE movimientos
  ADD COLUMN IF NOT EXISTS notas TEXT;
