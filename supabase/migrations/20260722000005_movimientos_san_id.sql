-- Renombrada desde 0016_san_y_cierre_extension.sql: colisionaba de versión con
-- 0016_alertas_stub.sql (dos migraciones "0016" distintas) y por eso nunca se
-- aplicó a producción -- san_id no existía, así que getSanesByEspacio() y las
-- acciones de registrar cuota/cobro fallaban en silencio o con error de columna.

ALTER TABLE movimientos ADD COLUMN IF NOT EXISTS san_id UUID REFERENCES sanes(id);

CREATE INDEX IF NOT EXISTS idx_movimientos_san ON movimientos(san_id) WHERE estado = 'activo';
