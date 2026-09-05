-- `fn_dias_retencion_papelera` es ejecutable por cualquiera y lee
-- `parametros_espacio` de cualquier espacio.
--
-- Lo encontró el inventario automático de `scripts/qa/verificar-rls.cjs`, que
-- se escribió para la misma clase de defecto que una revisión de seguridad
-- destapó en tres funciones de la fase del 5 sep. Esta venía de antes
-- (`20260823151000`) y arrastraba el defecto desde entonces.
--
-- Es `security definer`, recibe `p_espacio_id` por parámetro, no comprueba
-- nada, y `create function` concedió `execute` a `PUBLIC` por defecto. Un
-- usuario cualquiera —o `anon` con la clave pública— podía leer los días de
-- retención de la papelera de un espacio ajeno.
--
-- El dato es de poca monta. El arreglo se hace igual, por dos motivos: cuesta
-- una línea, y dejar la primitiva instalada significa que el día que alguien
-- añada un parámetro sensible se filtra solo sin que nadie vuelva a mirar.
--
-- Solo la llaman `fn_purgar_papelera` y `fn_adjuntos_purgables`, ambas
-- `SECURITY DEFINER` y ambas ya revocadas para el cliente. Revocarla no rompe
-- nada (verificado con grep sobre `src/` y `scripts/`).

revoke execute on function fn_dias_retencion_papelera(uuid) from public, anon, authenticated;

comment on function fn_dias_retencion_papelera(uuid) is
  'Días de retención de la papelera de un espacio. NO invocable desde el cliente: leería parametros_espacio de cualquier espacio.';
