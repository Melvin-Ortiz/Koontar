-- `fn_evaluar_alertas` es alcanzable por `anon`, y sin sesión no comprueba nada.
--
-- ── El agujero, medido ───────────────────────────────────────────────────
--
-- Con la clave publicable y SIN sesión:
--
--   POST /rest/v1/rpc/fn_evaluar_alertas  {"p_espacio_id": "<el de cualquiera>"}
--     → 200, sin error
--   POST /rest/v1/rpc/fn_evaluar_alertas  {}
--     → 200, evalúa TODOS los espacios de la base
--
-- La guarda de membresía existe, pero está dentro de un `if auth.uid() is not
-- null then ... end if`: sin sesión, `auth.uid()` es null y el bloque entero se
-- salta. La condición se escribió para que `pg_cron` pudiera llamarla sin
-- sesión —eso es correcto y sigue siéndolo—, pero PostgREST expone la misma
-- función al rol `anon`, que también llega sin sesión y toma exactamente el
-- mismo camino.
--
-- Efecto real: cualquiera con la clave publicable —que va en el bundle del
-- navegador, es pública por diseño— escribe filas en `alertas_generadas` de
-- todos los espacios, y hace que la base recorra todas las reglas de todos los
-- espacios en cada petición. No exfiltra datos (devuelve un contador), pero es
-- escritura cross-tenant y amplificación de carga con una sola llamada.
--
-- ── Por qué no lo cazó la guardia de `20260905006000` ────────────────────
--
-- `verificar-rls.cjs` inventaría funciones `SECURITY DEFINER` que aceptan un
-- uuid, siguen ejecutables por `authenticated` y **no mencionan
-- `espacio_miembros`** en su cuerpo. Ésta sí lo menciona, así que quedaba fuera
-- del inventario. El heurístico no distingue "comprueba membresía" de
-- "comprueba membresía a veces", y ese "a veces" era justo el agujero.
--
-- La corrida de esta migración viene acompañada de una segunda guardia en ese
-- script, con una regla que no admite matices: ninguna función `SECURITY
-- DEFINER` de `public` debe ser ejecutable por `anon`.
--
-- ── El arreglo: revocar, no añadir guardas ───────────────────────────────
--
-- Se conserva `authenticated`, donde la guarda de membresía SÍ corre y donde la
-- aplicación la necesita (`/alertas` y `/configuracion/alertas` la llaman con
-- la sesión del usuario). Se quita `anon` y `public`.
--
-- No se toca la condición `if auth.uid() is not null`: los trabajos de pg_cron
-- (`fn_evaluar_alertas_programado`) corren como el dueño de la función, que no
-- pasa por estos `grant`, y necesitan poder evaluar todos los espacios sin
-- sesión. Cerrar la puerta de `anon` no les afecta.

revoke execute on function fn_evaluar_alertas(uuid) from public, anon;

comment on function fn_evaluar_alertas(uuid) is
  'Evalúa las reglas activas de un espacio y genera avisos. Con sesión exige membresía; sin sesión evalúa todos los espacios, por eso NO es ejecutable por anon: solo authenticated y los trabajos de pg_cron.';

-- `fn_param_regla` no es `SECURITY DEFINER` ni toca ninguna tabla —recibe el
-- jsonb por parámetro—, así que exponerla no era un agujero. Se revoca igual
-- por el mismo motivo que `fn_parametro_numero` en `20260905006000`: solo la
-- llaman otras funciones SQL, y una función interna publicada como RPC es
-- superficie de ataque que nadie eligió.
revoke execute on function fn_param_regla(jsonb, text, numeric) from public, anon, authenticated;

-- ── Y el mismo defecto, dos veces más, en el onboarding ──────────────────
--
-- Buscando lo de arriba apareció esto, y es peor. Medido con la clave
-- publicable y SIN sesión:
--
--   POST /rest/v1/rpc/completar_onboarding_inicial
--        {"p_espacio_id": "<el de otro usuario>", ...}
--     → 200 {"ok": true, "cuenta_id": "fe4c3e63-..."}
--
-- `anon` creó una cuenta con saldo inicial dentro del espacio de otra persona.
--
-- La guarda que `20260905011000` añadió a `completar_onboarding_inicial` y a
-- `sembrar_subcategorias_espacio` tiene exactamente la misma forma que la de
-- `fn_evaluar_alertas`:
--
--     if auth.uid() is not null then
--       ... comprobar membresía ...
--     end if;
--
-- Contra un usuario autenticado funciona —`qa:rls` lo comprueba y pasa—, pero
-- `anon` no tiene `auth.uid()`, así que el bloque no se ejecuta y la escritura
-- cross-tenant sigue abierta. Una guarda que solo guarda cuando hay sesión deja
-- fuera justo al único rol que nunca ha demostrado ser nadie.
--
-- **No se toca el cuerpo de las dos funciones.** El wizard de onboarding es
-- territorio de otra sesión y reescribir su lógica desde aquí es pedir una
-- colisión; además la condición `auth.uid() is not null` puede tener un motivo
-- del lado del trigger de registro. Revocar `anon` cierra la puerta entera sin
-- cambiar una sola línea de comportamiento: las dos las llama el cliente con la
-- sesión del usuario, que es `authenticated` y sí pasa por la guarda.

revoke execute on function completar_onboarding_inicial(
  uuid, text, text, text, text, text, text, text, text, uuid, numeric
) from anon;

revoke execute on function sembrar_subcategorias_espacio(uuid) from anon;

comment on function completar_onboarding_inicial(
  uuid, text, text, text, text, text, text, text, text, uuid, numeric
) is
  'Cierra el onboarding de un espacio. Su guarda de membresía solo corre con sesión, así que NO es ejecutable por anon: sin esa revocación, cualquiera con la clave publicable crea una cuenta con saldo en el espacio de otro.';

comment on function sembrar_subcategorias_espacio(uuid) is
  'Siembra las subcategorías de un espacio. Misma guarda condicional que completar_onboarding_inicial, misma revocación de anon y por el mismo motivo.';
