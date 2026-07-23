-- Fix: completar_onboarding_inicial() insertaba p_account_type (TEXT) directo
-- en cuentas.tipo (enum tipo_cuenta) sin cast -- fallaba siempre con
-- "column \"tipo\" is of type tipo_cuenta but expression is of type text".
-- Confirmado en vivo contra producción en esta sesión: ningún usuario podía
-- terminar el onboarding por este error. Reproducido con
-- p_account_type = 'bancaria' (valor válido del enum) y aun así fallaba,
-- porque el parámetro llega como texto sin tipar en tiempo de parseo.
--
-- Nota relacionada (corregida junto a esta migración en el mismo commit,
-- fuera de SQL): la UI del onboarding (pantalla-cuenta.tsx) enviaba
-- 'bank'/'cash'/'digital_wallet'/'prepaid_card'/'other', ninguno de los
-- cuales es un valor del enum real (bancaria|efectivo|billetera_digital|
-- bolsillo_virtual|inversion). Se alineó a los mismos 3 valores que ya usa
-- correctamente crear-cuenta-dialog.tsx en el módulo Cuentas.

CREATE OR REPLACE FUNCTION public.completar_onboarding_inicial(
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
AS $function$
DECLARE
  v_cuenta_id UUID;
BEGIN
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

  INSERT INTO cuentas (
    espacio_id,
    nombre,
    tipo,
    banco_id,
    moneda_id,
    saldo_actual,
    es_principal
  ) VALUES (
    p_espacio_id,
    p_account_name,
    p_account_type::tipo_cuenta,
    p_bank_id,
    (SELECT id FROM monedas WHERE codigo_iso = p_currency_code LIMIT 1),
    COALESCE(p_initial_balance, 0),
    TRUE
  )
  RETURNING id INTO v_cuenta_id;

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
  WHERE c.espacio_id = p_espacio_id
  ON CONFLICT (espacio_id, categoria_id) DO NOTHING;

  RETURN jsonb_build_object(
    'ok', true,
    'cuenta_id', v_cuenta_id
  );
END;
$function$;
