-- Fix: 20260721200000_onboarding_v2.sql referencia espacios.currency_code
-- (en completar_onboarding_inicial() y en la lectura de OnboardingPage) pero
-- nunca la agregó a la tabla -- solo currency_symbol y currency_decimals.

ALTER TABLE espacios
  ADD COLUMN IF NOT EXISTS currency_code TEXT NOT NULL DEFAULT 'DOP';
