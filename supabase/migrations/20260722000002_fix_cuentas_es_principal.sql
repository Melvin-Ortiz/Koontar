-- Fix: 20260721200000_onboarding_v2.sql (completar_onboarding_inicial) y
-- lib/queries/onboarding.ts (obtenerMisionAsignada) asumen cuentas.es_principal,
-- pero ninguna migración la había agregado a la tabla.

ALTER TABLE cuentas
  ADD COLUMN IF NOT EXISTS es_principal BOOLEAN NOT NULL DEFAULT FALSE;
