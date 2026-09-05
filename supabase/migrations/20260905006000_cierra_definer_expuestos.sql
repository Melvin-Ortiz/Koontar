-- Tres funciones de esta misma fase quedaron invocables desde fuera saltándose
-- la RLS. Las cierra una revisión de seguridad de los cambios.
--
-- ── El patrón, que es lo que hay que recordar ────────────────────────────
--
-- `SECURITY DEFINER` apaga la RLS. Eso es correcto cuando la función ES la
-- frontera de confianza y la comprueba ella misma —como hace `fn_evaluar_alertas`,
-- que exige membresía antes de nada— y es un agujero cuando la función confía
-- en un `espacio_id` que le llega por parámetro.
--
-- Las tres siguientes cayeron por la misma grieta: se les puso `definer` para
-- poder escribir, no porque se hubiera evaluado quién puede llamarlas. Y en
-- Postgres, `create function` concede `execute` a `PUBLIC` por defecto: no
-- revocarlo las publica como RPC de PostgREST para `anon` y `authenticated`.
--
-- ── La regla para lo que venga ───────────────────────────────────────────
--
-- Una función `SECURITY DEFINER` que recibe un `espacio_id` por parámetro
-- necesita una de estas tres, sin excepción:
--
--   a) comprobar membresía en su cuerpo (patrón `fn_evaluar_alertas`);
--   b) `revoke execute ... from public, anon, authenticated` si solo la llaman
--      otras funciones o triggers (patrón `fn_purgar_papelera`);
--   c) no ser `definer` en absoluto, y dejar que la RLS haga su trabajo.

-- ── 1. fn_sembrar_reglas_alerta → (b) revocar ────────────────────────────
--
-- Solo la llaman el trigger `trg_espacios_sembrar_reglas_alerta` y
-- `fn_evaluar_alertas`, que ya exige membresía. La aplicación nunca la invoca
-- directamente (verificado con grep sobre `src/` y `scripts/`).
--
-- No se le añade la comprobación de membresía en el cuerpo, y el motivo importa:
-- el trigger corre `after insert on espacios`, cuando la fila de
-- `espacio_miembros` puede no existir todavía. Una guarda de membresía ahí
-- rompería el registro de usuarios nuevos — cambiar un agujero por una app que
-- no deja entrar a nadie.

revoke execute on function fn_sembrar_reglas_alerta(uuid) from public, anon, authenticated;

comment on function fn_sembrar_reglas_alerta(uuid) is
  'Crea las reglas por defecto de un espacio desde alerta_condiciones. Idempotente. NO invocable desde el cliente: la llaman el trigger de creación de espacio y fn_evaluar_alertas, que sí exige membresía.';

-- ── 2. fn_sembrar_kakeibo → (c) que decida la RLS ────────────────────────
--
-- Esta SÍ la llama la aplicación (`getResumenKakeibo`), así que revocarla no
-- vale. Pasa a `security invoker`, que es lo que debió ser desde el principio:
-- lee `categorias` y escribe `kakeibo_grupo_por_categoria`, y las dos tienen
-- RLS por `espacio_id`.
--
-- El efecto con un `espacio_id` ajeno es el mejor posible: el `select` de
-- `categorias` devuelve cero filas por RLS, así que no inserta nada y devuelve
-- 0. Ni escribe, ni filtra cuántas categorías tiene el otro espacio, ni hace
-- falta una excepción.
--
-- `fn_kakeibo_por_grupo`, en la misma migración, ya era `invoker`. Esta se
-- quedó en `definer` por inercia de "necesita insertar", que no es un motivo.

create or replace function fn_sembrar_kakeibo(p_espacio_id uuid)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_creadas integer := 0;
begin
  insert into kakeibo_grupo_por_categoria (espacio_id, categoria_id, grupo)
  select
    p_espacio_id,
    c.id,
    (case c.macro_categoria
       when 'necesidad'    then 'supervivencia'
       when 'deseo'        then 'opcional'
       when 'ahorro_deuda' then 'extra'
       else 'opcional'
     end)::grupo_kakeibo
  from categorias c
  where c.espacio_id = p_espacio_id
    and c.estado = 'activo'
    and c.tipo = 'gasto'
    and not exists (
      select 1 from kakeibo_grupo_por_categoria k
      where k.espacio_id = p_espacio_id and k.categoria_id = c.id and k.estado = 'activo'
    );

  get diagnostics v_creadas = row_count;
  return v_creadas;
end;
$$;

comment on function fn_sembrar_kakeibo(uuid) is
  'Siembra el mapeo Kakeibo de un espacio desde macro_categoria. SECURITY INVOKER: con un espacio ajeno la RLS deja el select vacío y no inserta nada.';

-- ── 3. Los lectores de parámetros → (b) revocar ──────────────────────────
--
-- `fn_parametro_booleano` se creó en esta fase sin `revoke`, así que quedó
-- ejecutable por `anon`: cualquiera con la anon key pública podía leer un
-- parámetro de un espacio ajeno pasando su uuid. Hoy los únicos parámetros
-- booleanos son los tres canales de alerta y el dato es de poca monta, pero la
-- primitiva queda instalada y el día que alguien añada un flag de privacidad se
-- filtra solo.
--
-- `fn_parametro_numero` arrastra el mismo defecto desde `20260823154000`. Se
-- revocan las dos a la vez: separarlas dejaría media puerta abierta y la
-- siguiente revisión tendría que volver a encontrarla.
--
-- Ninguna de las dos se llama desde la aplicación: solo desde otras funciones
-- SQL, que se ejecutan con los permisos de su propietario.

revoke execute on function fn_parametro_booleano(uuid, text, boolean) from public, anon, authenticated;
revoke execute on function fn_parametro_numero(uuid, text, numeric) from public, anon, authenticated;

comment on function fn_parametro_booleano(uuid, text, boolean) is
  'Parámetro booleano con la precedencia del sistema. NO invocable desde el cliente: leería parametros_espacio de cualquier espacio.';
