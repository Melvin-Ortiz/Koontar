-- Migration: Onboarding v2.0 - Parametrización regional, progreso, recomendaciones y catálogo de bancos
-- Ref: implementation_plan_onboarding_v2.md (Sección 7)

-- 1. Agregar campos regionales, calendario y onboarding a la tabla espacios
ALTER TABLE espacios
  ADD COLUMN IF NOT EXISTS country_code VARCHAR(2) NOT NULL DEFAULT 'DO',
  ADD COLUMN IF NOT EXISTS country_name TEXT NOT NULL DEFAULT 'República Dominicana',
  ADD COLUMN IF NOT EXISTS locale TEXT NOT NULL DEFAULT 'es-DO',
  ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'America/Santo_Domingo',
  ADD COLUMN IF NOT EXISTS currency_symbol TEXT NOT NULL DEFAULT 'RD$',
  ADD COLUMN IF NOT EXISTS currency_decimals SMALLINT NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS date_format TEXT NOT NULL DEFAULT 'DD/MM/YYYY',
  ADD COLUMN IF NOT EXISTS time_format TEXT NOT NULL DEFAULT '12h',
  ADD COLUMN IF NOT EXISTS number_format TEXT NOT NULL DEFAULT '1.000,00',
  ADD COLUMN IF NOT EXISTS decimal_separator CHAR(1) NOT NULL DEFAULT ',',
  ADD COLUMN IF NOT EXISTS thousands_separator CHAR(1) NOT NULL DEFAULT '.',
  ADD COLUMN IF NOT EXISTS banks_catalog_region VARCHAR(2) NOT NULL DEFAULT 'DO',
  ADD COLUMN IF NOT EXISTS income_frequency TEXT NOT NULL DEFAULT 'biweekly',
  ADD COLUMN IF NOT EXISTS forecast_cycle TEXT NOT NULL DEFAULT 'biweekly',
  ADD COLUMN IF NOT EXISTS calendar_template_id UUID,
  ADD COLUMN IF NOT EXISTS onboarding_chapter TEXT NOT NULL DEFAULT 'I',
  ADD COLUMN IF NOT EXISTS onboarding_screen TEXT NOT NULL DEFAULT 'welcome',
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS first_action_completed BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS first_action_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS first_action_type TEXT;

-- 2. Tabla de progreso de onboarding (onboarding_progress)
CREATE TABLE IF NOT EXISTS onboarding_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  espacio_id UUID NOT NULL REFERENCES espacios(id) ON DELETE CASCADE,
  current_chapter TEXT NOT NULL DEFAULT 'I',
  current_screen TEXT NOT NULL DEFAULT 'welcome',
  completion_pct SMALLINT NOT NULL DEFAULT 0,
  completed_screens TEXT[] NOT NULL DEFAULT '{}',
  temporary_answers JSONB NOT NULL DEFAULT '{}',
  finished BOOLEAN NOT NULL DEFAULT FALSE,
  last_updated TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE onboarding_progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY "onboarding_progress_owner" ON onboarding_progress
  FOR ALL
  USING (espacio_id IN (
    SELECT espacio_id FROM espacio_miembros WHERE user_id = auth.uid()
  ));

-- 3. Tabla catálogo de bancos (bancos_catalogo)
CREATE TABLE IF NOT EXISTS bancos_catalogo (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code VARCHAR(2) NOT NULL,
  nombre TEXT NOT NULL,
  nombre_corto TEXT,
  tipo TEXT NOT NULL DEFAULT 'banco', -- 'banco'|'cooperativa'|'wallet'|'otro'
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  orden INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE bancos_catalogo ENABLE ROW LEVEL SECURITY;

CREATE POLICY "bancos_catalogo_read" ON bancos_catalogo
  FOR SELECT
  USING (true);

-- Seed de Bancos de República Dominicana (DO)
INSERT INTO bancos_catalogo (country_code, nombre, nombre_corto, tipo, orden) VALUES
  ('DO', 'Banco Popular Dominicano', 'Popular', 'banco', 1),
  ('DO', 'Banreservas', 'Banreservas', 'banco', 2),
  ('DO', 'Banco BHD', 'BHD', 'banco', 3),
  ('DO', 'Scotiabank República Dominicana', 'Scotiabank', 'banco', 4),
  ('DO', 'Asociación Popular de Ahorros y Préstamos', 'APAP', 'banco', 5),
  ('DO', 'Banco Santa Cruz', 'Santa Cruz', 'banco', 6),
  ('DO', 'Banco Caribe', 'Caribe', 'banco', 7),
  ('DO', 'Asociación La Nacional', 'La Nacional', 'banco', 8),
  ('DO', 'Banco Promerica', 'Promerica', 'banco', 9),
  ('DO', 'Citibank República Dominicana', 'Citibank', 'banco', 10),
  ('DO', 'tPago', 'tPago', 'wallet', 11),
  ('DO', 'AZUL', 'AZUL', 'wallet', 12)
ON CONFLICT DO NOTHING;

-- Seed de Bancos de USA (US)
INSERT INTO bancos_catalogo (country_code, nombre, nombre_corto, tipo, orden) VALUES
  ('US', 'JPMorgan Chase', 'Chase', 'banco', 1),
  ('US', 'Bank of America', 'BofA', 'banco', 2),
  ('US', 'Wells Fargo', 'Wells Fargo', 'banco', 3),
  ('US', 'Citibank US', 'Citi', 'banco', 4),
  ('US', 'Capital One', 'Capital One', 'banco', 5)
ON CONFLICT DO NOTHING;

-- 4. Tabla de Recomendaciones (recomendaciones)
CREATE TABLE IF NOT EXISTS recomendaciones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  espacio_id UUID NOT NULL REFERENCES espacios(id) ON DELETE CASCADE,
  rule_id TEXT NOT NULL,
  rule_version TEXT NOT NULL DEFAULT '1.0',
  category TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 1,
  reason_template TEXT NOT NULL,
  variables JSONB NOT NULL DEFAULT '{}',
  reason_rendered TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- pending|accepted|modified|dismissed|expired
  shown_at TIMESTAMPTZ,
  accepted_at TIMESTAMPTZ,
  modified_at TIMESTAMPTZ,
  dismissed_at TIMESTAMPTZ,
  dismissed_until TIMESTAMPTZ,
  user_action JSONB,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

ALTER TABLE recomendaciones ENABLE ROW LEVEL SECURITY;

CREATE POLICY "recomendaciones_owner" ON recomendaciones
  FOR ALL
  USING (espacio_id IN (
    SELECT espacio_id FROM espacio_miembros WHERE user_id = auth.uid()
  ));

-- 5. Tabla etiqueta_por_categoria (Parametrización dinámica por espacio)
CREATE TABLE IF NOT EXISTS etiqueta_por_categoria (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  espacio_id UUID NOT NULL REFERENCES espacios(id) ON DELETE CASCADE,
  categoria_id UUID NOT NULL REFERENCES categorias(id) ON DELETE CASCADE,
  etiqueta_tipo VARCHAR(20) NOT NULL CHECK (etiqueta_tipo IN ('necesidad', 'deseo', 'ahorro', 'deuda', 'libre')),
  nivel_prioridad INTEGER DEFAULT 3 CHECK (nivel_prioridad BETWEEN 1 AND 5),
  limite_sugerido_pct NUMERIC(5,2),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT uq_espacio_categoria UNIQUE (espacio_id, categoria_id)
);

ALTER TABLE etiqueta_por_categoria ENABLE ROW LEVEL SECURITY;

CREATE POLICY "etiqueta_por_categoria_owner" ON etiqueta_por_categoria
  FOR ALL
  USING (espacio_id IN (
    SELECT espacio_id FROM espacio_miembros WHERE user_id = auth.uid()
  ));

-- 6. Función RPC atómica para completar el onboarding
CREATE OR REPLACE FUNCTION completar_onboarding_inicial(
  p_espacio_id UUID,
  p_country_code TEXT,
  p_country_name TEXT,
  p_locale TEXT,
  p_timezone TEXT,
  p_currency_code TEXT,
  p_income_frequency TEXT,
  p_account_type TEXT,
  p_account_name TEXT,
  p_bank_id UUID DEFAULT NULL,
  p_initial_balance NUMERIC DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_cuenta_id UUID;
BEGIN
  -- Actualizar espacio
  UPDATE espacios
  SET
    country_code = p_country_code,
    country_name = p_country_name,
    locale = p_locale,
    timezone = p_timezone,
    currency_code = p_currency_code,
    income_frequency = p_income_frequency,
    onboarding_completed = TRUE,
    onboarding_completed_at = NOW()
  WHERE id = p_espacio_id;

  -- Crear cuenta principal
  INSERT INTO cuentas (
    espacio_id,
    nombre,
    tipo,
    banco_id,
    moneda,
    saldo_actual,
    es_principal
  ) VALUES (
    p_espacio_id,
    p_account_name,
    p_account_type,
    p_bank_id,
    p_currency_code,
    COALESCE(p_initial_balance, 0),
    TRUE
  )
  RETURNING id INTO v_cuenta_id;

  -- Poblar etiquetado por defecto según categorías existentes
  INSERT INTO etiqueta_por_categoria (espacio_id, categoria_id, etiqueta_tipo, nivel_prioridad, limite_sugerido_pct)
  SELECT 
    p_espacio_id,
    c.id,
    CASE 
      WHEN LOWER(c.nombre) SIMILAR TO '%(vivienda|alquiler|comida|supermercado|salud|transporte|servicios|luz|agua)%' THEN 'necesidad'
      WHEN LOWER(c.nombre) SIMILAR TO '%(prestamo|tarjeta|deuda)%' THEN 'deuda'
      WHEN LOWER(c.nombre) SIMILAR TO '%(ahorro|fondo|inversion)%' THEN 'ahorro'
      ELSE 'deseo'
    END AS etiqueta_tipo,
    3,
    CASE 
      WHEN LOWER(c.nombre) SIMILAR TO '%(vivienda|alquiler)%' THEN 30.00
      WHEN LOWER(c.nombre) SIMILAR TO '%(comida|supermercado)%' THEN 15.00
      ELSE 5.00
    END AS limite_sugerido_pct
  FROM categorias c
  WHERE c.espacio_id = p_espacio_id OR c.es_sistema = TRUE
  ON CONFLICT (espacio_id, categoria_id) DO NOTHING;

  RETURN jsonb_build_object(
    'ok', true,
    'cuenta_id', v_cuenta_id
  );
END;
$$;
