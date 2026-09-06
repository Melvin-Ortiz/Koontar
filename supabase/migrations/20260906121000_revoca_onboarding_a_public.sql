-- El `revoke ... from anon` de la migración anterior no cerró nada, y el motivo
-- merece quedar escrito porque es la trampa completa del modelo de permisos.
--
-- ── Lo que pasó ──────────────────────────────────────────────────────────
--
-- `20260906120000` revocó `anon` de `completar_onboarding_inicial` y de
-- `sembrar_subcategorias_espacio`. La migración corrió sin error. Y después:
--
--   ok     anon NO puede evaluar el espacio de nadie
--   FALLA  anon NO puede completar el onboarding del espacio de nadie
--            -> sin error: lo completo
--
-- La diferencia entre las dos: a `fn_evaluar_alertas` se le revocó
-- `from public, anon`; a estas dos, solo `from anon`.
--
-- **`revoke ... from anon` no quita lo que `PUBLIC` concede.** `PUBLIC` no es
-- un rol al que `anon` pertenezca: es un privilegio implícito que tiene todo el
-- mundo, y se resta aparte. Como `create function` concede `execute` a `PUBLIC`
-- por defecto, revocarle a `anon` un permiso que nunca tuvo a su nombre es una
-- operación válida, silenciosa y completamente inútil.
--
-- Es la misma familia que el resto de esta fase: la sentencia devuelve éxito y
-- no cambia nada. Solo lo dijo la comprobación que volvió a llamar como `anon`
-- y miró el resultado.
--
-- ── El arreglo ──────────────────────────────────────────────────────────
--
-- Quitar el privilegio implícito y devolvérselo explícitamente al único rol que
-- debe tenerlo. El orden importa: revocar `PUBLIC` deja a `authenticated` sin
-- permiso si no tenía concesión propia, y eso rompería el registro de todos los
-- usuarios nuevos — cambiar un agujero por una app que no deja entrar a nadie.
-- Por eso el `grant` va justo detrás, y por eso `qa:rls` comprueba las dos
-- caras: que `anon` no puede, y que el dueño del espacio SÍ.

revoke execute on function completar_onboarding_inicial(
  uuid, text, text, text, text, text, text, text, text, uuid, numeric
) from public, anon;

grant execute on function completar_onboarding_inicial(
  uuid, text, text, text, text, text, text, text, text, uuid, numeric
) to authenticated;

revoke execute on function sembrar_subcategorias_espacio(uuid) from public, anon;

grant execute on function sembrar_subcategorias_espacio(uuid) to authenticated;
