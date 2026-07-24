-- Fase B (documento maestro 5.1.3, 5.2.7) — limpieza de deuda técnica
-- encontrada al construir el CRUD real de categorías/subcategorías.
--
-- Hallazgo: `etiqueta_por_categoria` (singular) es escritura muerta desde que
-- se creó (20260721200000_onboarding_v2.sql). `completar_onboarding_inicial`
-- la poblaba con un heurístico frágil (SIMILAR TO sobre el nombre de la
-- categoría) para inferir necesidad/deseo/ahorro/deuda -- pero ningún
-- componente del cliente la lee jamás (`grep` en todo `src/` no encuentra
-- ninguna referencia). El sistema real usa dos cosas distintas, ambas ya
-- conectadas:
--   1. `categorias.macro_categoria` (necesidad|deseo|ahorro_deuda) -- viene
--      del catálogo sembrado, lo lee el motor de "aplicar presupuesto"
--      (presupuesto-plantillas.ts).
--   2. `etiquetas_por_categoria` (plural) -- el mapeo Fijo/Semanal/Ocio/
--      Movilidad editable en Configuración → Categorías (lib/queries/
--      etiquetas.ts), un concepto totalmente distinto.
-- Mantener las dos tablas vivas invitaba a que una tercera persona asumiera
-- que `etiqueta_por_categoria` (singular) era la fuente de verdad real.

-- 1. La función deja de escribir en la tabla muerta -- mismo cuerpo que
--    20260723232341, sin el INSERT a etiqueta_por_categoria.
create or replace function public.completar_onboarding_inicial(
  p_espacio_id uuid,
  p_country_code text,
  p_country_name text,
  p_locale text,
  p_timezone text,
  p_currency_code text,
  p_income_frequency text,
  p_account_type text,
  p_account_name text,
  p_bank_id uuid default null,
  p_initial_balance numeric default 0
)
returns jsonb
language plpgsql
security definer
as $function$
declare
  v_cuenta_id uuid;
begin
  update espacios
  set
    country_code = p_country_code,
    country_name = p_country_name,
    locale = p_locale,
    timezone = p_timezone,
    currency_code = p_currency_code,
    income_frequency = p_income_frequency,
    onboarding_completed = true,
    onboarding_completed_at = now()
  where id = p_espacio_id;

  insert into cuentas (
    espacio_id,
    nombre,
    tipo,
    banco_id,
    moneda_id,
    saldo_actual,
    es_principal
  ) values (
    p_espacio_id,
    p_account_name,
    p_account_type::tipo_cuenta,
    p_bank_id,
    (select id from monedas where codigo_iso = p_currency_code limit 1),
    coalesce(p_initial_balance, 0),
    true
  )
  returning id into v_cuenta_id;

  return jsonb_build_object(
    'ok', true,
    'cuenta_id', v_cuenta_id
  );
end;
$function$;

-- 2. La tabla misma no tiene otro uso (confirmado por grep) -- se elimina en
--    vez de dejarla huérfana y sin escritores.
drop table if exists etiqueta_por_categoria;
