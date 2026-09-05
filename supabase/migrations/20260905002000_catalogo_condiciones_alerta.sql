-- El motor de alertas vuelve a ser lo que el documento maestro especifica.
--
-- ── La desviación que esto corrige ───────────────────────────────────────
--
-- §7.3.3 del documento maestro es explícito: la Edge Function "lee la tabla
-- `reglas_alerta` (catálogo, 5.13) → evalúa condiciones contra los datos", y
-- remata: *"cada fila de la tabla es una regla del catálogo con sus
-- parámetros, no código nuevo"*.
--
-- Lo construido en `20260823154000` hace lo contrario: cablea cuatro
-- condiciones dentro de `fn_evaluar_alertas` y deja `reglas_alerta` vacía.
-- Medido en producción: **0 filas**. Funciona, pero:
--
--   * añadir una condición es una migración de SQL, y §5.13 pide diez;
--   * el umbral es global por espacio (`parametros_espacio`), no por regla, así
--     que no se puede vigilar una tarjeta al 50% y otra al 80%;
--   * los canales por regla no tienen dónde vivir — y por eso los parámetros
--     `alertas.canal.in_app`, `.push` y `.correo` llevan una fase entera
--     sembrados **sin que ningún código los lea**. La tabla vacía no era un
--     descuido: era el síntoma;
--   * no existe pantalla de reglas porque no hay nada que editar.
--
-- `CLAUDE.md` zanja la disyuntiva: "Si el documento maestro choca con una
-- 'mejor práctica' genérica, gana el documento".
--
-- ── Lo que NO se descarta ────────────────────────────────────────────────
--
-- La fase anterior dejó cuatro condiciones sin implementar con un razonamiento
-- correcto: *"un motor de alertas que alerta de más se silencia, y entonces
-- tampoco avisa de lo que importa"*. Ese razonamiento no se tira: se codifica.
-- Cada condición que depende de historial declara `requiere_historial` y lleva
-- `minimo_historial` entre sus parámetros; por debajo de esa muestra la regla
-- NO evalúa. Así la condición existe sin inventarse avisos.

-- ── 1. Catálogo global de condiciones ────────────────────────────────────
--
-- Es global y de solo lectura para el usuario: se elige entre lo que el
-- producto sabe vigilar, no se inventan condiciones nuevas. Una condición es
-- código (un bloque del evaluador); una REGLA es datos.

create table if not exists alerta_condiciones (
  codigo text primary key,
  etiqueta text not null,
  descripcion text not null,
  severidad_default severidad_alerta not null,
  -- Ruta relativa de la app, nunca URL absoluta: una URL absoluta en una
  -- notificación es un vector de phishing. Mismo criterio que alertas_generadas.
  ruta text not null,
  -- Si necesita una muestra mínima de datos para no mentir.
  requiere_historial boolean not null default false,
  -- Qué parámetros admite y con qué valor por defecto:
  --   {"dias": {"tipo": "entero", "default": 3, "etiqueta": "Días de aviso"}}
  -- Se guarda el esquema y no solo los valores para que la pantalla de reglas
  -- pueda construir el formulario sin cablear nada.
  parametros_schema jsonb not null default '{}'::jsonb,
  -- Si una regla nueva nace encendida. Las condiciones ruidosas nacen apagadas
  -- para que el usuario las active cuando las entienda, no al revés.
  activa_por_defecto boolean not null default true,
  orden integer not null default 0,
  created_at timestamptz not null default now()
);

alter table alerta_condiciones enable row level security;

-- Catálogo global: todo el mundo lo lee, nadie lo escribe desde la app.
drop policy if exists alerta_condiciones_select on alerta_condiciones;
create policy alerta_condiciones_select on alerta_condiciones
  for select to authenticated using (true);

comment on table alerta_condiciones is
  'Catálogo global de §5.13: lo que el producto sabe vigilar. Cada fila de reglas_alerta apunta aquí.';

-- ── 2. Las diez condiciones de §5.13, más saldo_bajo ─────────────────────
--
-- `saldo_bajo` no está en la tabla de §5.13, pero su parámetro
-- (`alertas.saldo_bajo.monto`) se sembró en `20260823154000` y se quedó sin
-- evaluador: un umbral configurable que no vigilaba nada. Aquí pasa a ser una
-- condición de primera clase en vez de un parámetro huérfano.

insert into alerta_condiciones
  (codigo, etiqueta, descripcion, severidad_default, ruta, requiere_historial, parametros_schema, activa_por_defecto, orden)
values
  ('pago_prestamo_proximo', 'Pago de préstamo próximo',
   'Avisa cuando falten pocos días para el día de pago de una deuda con saldo pendiente.',
   'aviso', '/deudas', false,
   '{"dias": {"tipo": "entero", "default": 3, "etiqueta": "Días de antelación", "min": 0, "max": 28}}'::jsonb,
   true, 10),

  ('corte_tarjeta', 'Corte de tarjeta',
   'Avisa antes de la fecha de corte: lo que compres después entra en el próximo estado de cuenta.',
   'info', '/deudas', false,
   '{"dias": {"tipo": "entero", "default": 2, "etiqueta": "Días de antelación", "min": 0, "max": 28}}'::jsonb,
   true, 20),

  ('pago_tarjeta_vence', 'Pago de tarjeta por vencer',
   'Avisa antes de la fecha límite de pago de una tarjeta con saldo.',
   'aviso', '/deudas', false,
   '{"dias": {"tipo": "entero", "default": 3, "etiqueta": "Días de antelación", "min": 0, "max": 28}}'::jsonb,
   true, 30),

  ('utilizacion_alta', 'Utilización de tarjeta alta',
   'Avisa cuando el saldo de una tarjeta supera un porcentaje de su límite.',
   'critica', '/deudas', false,
   '{"pct": {"tipo": "porcentaje", "default": 50, "etiqueta": "Utilización a partir de la cual avisar", "min": 1, "max": 100}}'::jsonb,
   true, 40),

  ('presupuesto_al_limite', 'Presupuesto al límite',
   'Avisa cuando una categoría del presupuesto cruza un porcentaje de ejecución.',
   'aviso', '/presupuesto', false,
   '{"pct": {"tipo": "porcentaje", "default": 90, "etiqueta": "Ejecución a partir de la cual avisar", "min": 1, "max": 200}}'::jsonb,
   true, 50),

  ('saldo_bajo', 'Saldo bajo en una cuenta',
   'Avisa cuando el saldo de una cuenta cae por debajo de un monto.',
   'aviso', '/cuentas', false,
   '{"monto": {"tipo": "numero", "default": 1000, "etiqueta": "Saldo mínimo", "min": 0}}'::jsonb,
   true, 60),

  ('meta_en_riesgo', 'Meta en riesgo',
   'Avisa cuando al ritmo actual de aportes una meta no llegará a su fecha objetivo.',
   'aviso', '/metas', false,
   '{"tolerancia_pct": {"tipo": "porcentaje", "default": 10, "etiqueta": "Margen tolerado de retraso", "min": 0, "max": 100}}'::jsonb,
   true, 70),

  ('fondo_emergencia_bajo', 'Fondo de emergencia bajo',
   'Avisa cuando el fondo de emergencia cubre menos meses de gasto que el mínimo fijado.',
   'aviso', '/metas', true,
   '{"meses_minimos": {"tipo": "numero", "default": 3, "etiqueta": "Meses de cobertura mínimos", "min": 1, "max": 24},
     "minimo_historial": {"tipo": "entero", "default": 3, "etiqueta": "Meses de historial necesarios", "min": 1, "max": 24}}'::jsonb,
   true, 80),

  ('suscripcion_por_vencer', 'Suscripción o recurrente por vencer',
   'Avisa antes de que toque una transacción programada, para que no sorprenda.',
   'info', '/transacciones/programadas', false,
   '{"dias": {"tipo": "entero", "default": 5, "etiqueta": "Días de antelación", "min": 0, "max": 60}}'::jsonb,
   true, 90),

  ('conciliacion_pendiente', 'Conciliación pendiente',
   'Avisa cuando una cuenta bancaria lleva demasiado tiempo sin conciliarse.',
   'info', '/transacciones', false,
   '{"dias": {"tipo": "entero", "default": 35, "etiqueta": "Días sin conciliar", "min": 1, "max": 365}}'::jsonb,
   true, 100),

  ('gasto_inusual', 'Gasto inusual',
   'Avisa cuando un gasto se sale de lo normal en su categoría (media más k desviaciones).',
   'aviso', '/transacciones', true,
   '{"k": {"tipo": "numero", "default": 2, "etiqueta": "Desviaciones sobre la media", "min": 1, "max": 5},
     "minimo_historial": {"tipo": "entero", "default": 6, "etiqueta": "Gastos previos necesarios en la categoría", "min": 3, "max": 100}}'::jsonb,
   -- Nace APAGADA. Es la única condición que puede disparar varias veces al día
   -- y la que más depende de que el usuario haya categorizado bien. Encenderla
   -- por defecto en un espacio recién poblado es la receta para que la campana
   -- se vuelva ruido y el usuario deje de mirarla.
   false, 110)
on conflict (codigo) do update set
  etiqueta = excluded.etiqueta,
  descripcion = excluded.descripcion,
  severidad_default = excluded.severidad_default,
  ruta = excluded.ruta,
  requiere_historial = excluded.requiere_historial,
  parametros_schema = excluded.parametros_schema,
  orden = excluded.orden;

-- ── 3. `reglas_alerta` gana su contrato ──────────────────────────────────
--
-- La tabla existía desde 0016 con `codigo text` suelto: cualquier cadena valía,
-- y una regla con un código inventado habría sido invisible hasta que alguien
-- se preguntara por qué no avisa. Ahora apunta al catálogo.

alter table reglas_alerta
  drop constraint if exists reglas_alerta_codigo_fkey;

alter table reglas_alerta
  add constraint reglas_alerta_codigo_fkey
  foreign key (codigo) references alerta_condiciones(codigo);

-- Una regla por condición y espacio. Sin esto, sembrar dos veces duplicaría
-- las reglas y el usuario recibiría cada aviso por partida doble.
drop index if exists uq_reglas_alerta_espacio_codigo;
create unique index uq_reglas_alerta_espacio_codigo
  on reglas_alerta (espacio_id, codigo)
  where estado = 'activo';

-- ── 4. Qué canal disparó cada aviso ──────────────────────────────────────
--
-- `alertas_generadas` sabía QUÉ se disparó y si se envió, pero no POR DÓNDE
-- debía enviarse. El despachador mandaba push a todo el mundo que tuviera un
-- dispositivo registrado, sin mirar preferencias — no había preferencia que
-- mirar. Se copia el canal de la regla en el momento de generar el aviso, y no
-- se lee de la regla al despachar: cambiar el canal de una regla no debe
-- reescribir por dónde tenía que haberse enviado un aviso de la semana pasada.
alter table alertas_generadas
  add column if not exists canal text[] not null default '{in_app}';

comment on column alertas_generadas.canal is
  'Canales por los que debía salir este aviso, copiados de la regla al generarlo. Histórico: no se recalcula.';

-- ── 5. Sembrar las reglas de un espacio ──────────────────────────────────

/**
 * Resuelve un parámetro BOOLEANO con la misma precedencia que el numérico.
 *
 * Hacía falta y no existía: `fn_parametro_numero` era el único lector, y los
 * tres parámetros de canal (`alertas.canal.in_app`, `.push`, `.correo`) se
 * sembraron como `'true'::jsonb` / `'false'::jsonb` con `tipo_dato = 'booleano'`.
 * Leerlos con el lector numérico revienta con
 * `invalid input syntax for type numeric: "true"`.
 *
 * Lo atrapó `qa:migraciones` en su transacción revertida, antes de tocar
 * producción — que es exactamente para lo que existe ese arnés.
 */
create or replace function fn_parametro_booleano(p_espacio_id uuid, p_clave text, p_fallback boolean)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select (pe.valor #>> '{}')::boolean
       from parametros_espacio pe
      where pe.espacio_id = p_espacio_id and pe.parametro_clave = p_clave and pe.estado = 'activo'),
    (select (pc.valor_default #>> '{}')::boolean
       from parametros_catalogo pc where pc.clave = p_clave),
    p_fallback
  );
$$;

comment on function fn_parametro_booleano(uuid, text, boolean) is
  'Parámetro booleano con la precedencia del sistema: override activo del espacio → default del catálogo global.';

/**
 * Crea las reglas por defecto de un espacio a partir del catálogo.
 *
 * Idempotente: se puede llamar mil veces y solo añade lo que falte. Eso importa
 * porque la llaman tres sitios distintos —el trigger de creación de espacio, el
 * relleno de esta migración y el propio evaluador como red de seguridad— y
 * ninguno debe pisar lo que el usuario haya configurado a mano.
 *
 * Los canales por defecto salen de `alertas.canal.*`, los tres parámetros que
 * llevaban una fase sembrados sin lector. Aquí es donde por fin significan algo.
 */
create or replace function fn_sembrar_reglas_alerta(p_espacio_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_creadas integer := 0;
  v_canal text[];
begin
  v_canal := array_remove(array[
    case when fn_parametro_booleano(p_espacio_id, 'alertas.canal.in_app', true) then 'in_app' end,
    case when fn_parametro_booleano(p_espacio_id, 'alertas.canal.push', false) then 'push' end,
    case when fn_parametro_booleano(p_espacio_id, 'alertas.canal.correo', false) then 'correo' end
  ], null);

  -- Un espacio sin ningún canal no recibiría nada y las alertas se generarían
  -- para nadie. La campana de la app siempre existe.
  if array_length(v_canal, 1) is null then
    v_canal := array['in_app'];
  end if;

  insert into reglas_alerta (espacio_id, codigo, nombre, condicion, accion, parametros, canal, activa)
  select
    p_espacio_id,
    c.codigo,
    c.etiqueta,
    jsonb_build_object('tipo', c.codigo),
    jsonb_build_object('notificar', true),
    -- Solo los valores por defecto declarados en el catálogo. Nada cableado.
    coalesce(
      (select jsonb_object_agg(clave, valor -> 'default')
         from jsonb_each(c.parametros_schema) as s(clave, valor)),
      '{}'::jsonb
    ),
    v_canal,
    c.activa_por_defecto
  from alerta_condiciones c
  where not exists (
    select 1 from reglas_alerta r
    where r.espacio_id = p_espacio_id and r.codigo = c.codigo and r.estado = 'activo'
  );

  get diagnostics v_creadas = row_count;
  return v_creadas;
end;
$$;

comment on function fn_sembrar_reglas_alerta(uuid) is
  'Crea las reglas por defecto de un espacio desde alerta_condiciones. Idempotente; respeta lo que el usuario ya configuró.';

grant execute on function fn_sembrar_reglas_alerta(uuid) to authenticated;

-- ── 6. Un espacio nuevo nace con sus reglas ──────────────────────────────
--
-- Trigger propio sobre `espacios` en vez de tocar `fn_handle_new_user`: esa
-- función es territorio del onboarding y se está rediseñando en paralelo. Un
-- trigger separado hace lo mismo sin que las dos sesiones se pisen.

create or replace function fn_espacios_sembrar_reglas_alerta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform fn_sembrar_reglas_alerta(new.id);
  return new;
end;
$$;

drop trigger if exists trg_espacios_sembrar_reglas_alerta on espacios;
create trigger trg_espacios_sembrar_reglas_alerta
  after insert on espacios
  for each row execute function fn_espacios_sembrar_reglas_alerta();

-- ── 7. Relleno de los espacios que ya existen ────────────────────────────
--
-- Sin esto, migrar el evaluador a "dirigido por tabla" APAGARÍA las alertas de
-- todos los espacios actuales en silencio: reglas vacías, cero avisos, ningún
-- error. Es el riesgo nº1 de esta fase y se resuelve en la misma transacción
-- que lo introduce.
do $$
declare
  e record;
  v_total integer := 0;
begin
  for e in select id from espacios where estado = 'activo' loop
    v_total := v_total + fn_sembrar_reglas_alerta(e.id);
  end loop;
  raise notice 'Reglas de alerta sembradas en espacios existentes: %', v_total;
end $$;
