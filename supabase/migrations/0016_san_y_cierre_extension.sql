-- Migración complementaria 0016_san_y_cierre_extension.sql
-- Añade san_id a movimientos para relacionar pagos/cobros directamente a sanes

ALTER TABLE movimientos ADD COLUMN IF NOT EXISTS san_id UUID REFERENCES sanes(id);

CREATE INDEX IF NOT EXISTS idx_movimientos_san ON movimientos(san_id) WHERE estado = 'activo';
