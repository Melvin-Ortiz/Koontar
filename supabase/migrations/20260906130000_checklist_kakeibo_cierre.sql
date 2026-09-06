-- El paso 2 del cierre mensual (§5.19), que llevaba dos fases sin poder existir.
--
-- §5.19 define el cierre como cuatro pasos: (1) verificar conciliación,
-- (2) **correr el checklist Kakeibo si está activo**, (3) guardar snapshots,
-- (4) marcar el periodo cerrado. El paso 2 se omitía con un motivo correcto —la
-- vista Kakeibo no existía—, y desde `20260905005000` sí existe. Lo que falta es
-- dónde guardar las respuestas.
--
-- El método, según §5.2 del documento maestro: *"checklist de reflexión al
-- cierre del mes (las 4 preguntas como formulario breve)"*. Las cuatro preguntas
-- ya viven en `src/lib/kakeibo.ts` y la vista las enseña con los números al
-- lado; lo que no había era manera de contestarlas.
--
-- ── Por qué una columna y no una tabla de snapshot ───────────────────────
--
-- La tentación es imitar a `patrimonio_snapshots` y `kpi_valores_snapshot`, que
-- cuelgan de `periodos_cierre` con su propia tabla. Sería un error, y de los que
-- se pagan:
--
--   * Esas dos son **inmutables por diseño**: son una foto de un cálculo, y
--     reescribirlas reescribiría el pasado. Una reflexión es lo contrario —son
--     las palabras del usuario sobre su propio mes—, y quien reabre un periodo
--     para corregirlo tiene todo el derecho a matizar lo que escribió.
--   * Precisamente por ser inmutables, esas tablas tienen hoy un caso sin
--     resolver: reabrir y volver a cerrar no genera fila nueva porque sus
--     índices `unique` bloquean la segunda (`PENDIENTES.md`). Copiar esa forma
--     sería copiar el defecto.
--
-- Una columna `jsonb` en el propio periodo es una respuesta por periodo, se
-- actualiza sin ceremonia, hereda la RLS de `periodos_cierre` y no añade
-- superficie nueva. Es un texto del usuario, no un dato calculado: no hay nada
-- que auditar contra un recálculo.
--
-- La forma es `{"tengo": "...", "ahorrar": "...", "gastando": "...",
-- "mejorar": "..."}`, con claves estables y no con índices: las preguntas son
-- una lista ordenada en TypeScript, y guardar por posición haría que reordenar
-- esa lista reescribiera en silencio el significado de lo ya contestado.
-- Las claves ausentes son preguntas sin responder, que es un estado válido: el
-- cierre es "sugerido, no forzoso" (§5.19) y el checklist también.

alter table periodos_cierre
  add column if not exists kakeibo_reflexion jsonb;

comment on column periodos_cierre.kakeibo_reflexion is
  'Respuestas del checklist Kakeibo de §5.19 paso 2, por clave estable (tengo, ahorrar, gastando, mejorar). Editable: son las palabras del usuario, no una foto de un cálculo. null = no se contestó.';

-- ── El interruptor de "si está activo" ───────────────────────────────────
--
-- §5.19 dice "si está activo", así que tiene que haber algo que se pueda
-- apagar; y la regla del proyecto es que ningún umbral ni conmutador vive
-- cableado en el código. Va al catálogo de parámetros, con la precedencia de
-- siempre: override activo del espacio → default global.
--
-- Nace ENCENDIDO. Es un formulario de cuatro campos opcionales que aparece en
-- un diálogo que el usuario abrió a propósito; el coste de verlo es un vistazo,
-- y el coste de que nazca apagado es que nadie descubra que existe. Quien no lo
-- quiera lo apaga una vez.
insert into parametros_catalogo (clave, etiqueta, descripcion, tipo_dato, valor_default, modulo, unidad)
values
  ('cierre.kakeibo.checklist', 'Checklist Kakeibo al cerrar el mes',
   'Preguntar las cuatro preguntas del método Kakeibo antes de cerrar un periodo',
   'booleano', 'true'::jsonb, 'cierre', null)
on conflict (clave) do nothing;
