-- Motor de alertas (§5.13, §7.3.3).
--
-- `reglas_alerta` existe desde 0016 y estaba VACÍA: un catálogo sin evaluador,
-- sin bandeja donde dejar lo evaluado y sin una línea de interfaz. Esta
-- migración añade las tres cosas que faltaban.
--
-- ── Por qué tres tablas y no una ────────────────────────────────────────
--
--   reglas_alerta        (ya existía)  qué vigilar y con qué umbral
--   alertas_generadas    (nueva)       qué se disparó, cuándo, y si se leyó
--   suscripciones_push   (nueva)       a qué dispositivos empujar
--
-- Mezclarlas sería el error clásico: si la alerta viviera dentro de la regla,
-- cambiar el umbral reescribiría el historial de avisos ya recibidos, y no se
-- podría saber si al usuario se le avisó a tiempo.
--
-- ── Sobre los canales ────────────────────────────────────────────────────
--
-- `reglas_alerta.canal` ya era `text[]` con default `{in_app}`. Se mantiene:
-- in_app siempre funciona, push depende de que el usuario dé permiso, y correo
-- depende del SMTP propio. Cada canal se marca por separado en
-- `alertas_generadas` para que un fallo del correo no borre la alerta in-app.

-- ── Bandeja de alertas ───────────────────────────────────────────────────

create type severidad_alerta as enum ('info', 'aviso', 'critica');

create table alertas_generadas (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  regla_id uuid references reglas_alerta(id),
  codigo text not null,
  severidad severidad_alerta not null default 'aviso',
  titulo text not null,
  cuerpo text not null,
  -- A dónde lleva al pulsarla. Ruta relativa de la app, nunca URL absoluta:
  -- una URL absoluta en una notificación es un vector de phishing si algún día
  -- el contenido lo compone algo que no sea esta función.
  ruta text,

  -- Identidad de la ocurrencia, para no repetir el mismo aviso cada noche.
  -- Ej: 'utilizacion_alta:<tarjeta_id>:2026-08'. La unicidad la garantiza el
  -- índice de abajo, no la aplicación.
  clave_ocurrencia text not null,

  leida_at timestamptz,
  push_enviada_at timestamptz,
  correo_enviado_at timestamptz,
  /** Último error de envío, para poder diagnosticar sin abrir los logs. */
  error_envio text,

  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- La red que impide duplicar un aviso. Va como índice único y no como
-- comprobación en la aplicación: el evaluador puede correr a la vez desde
-- pg_cron y desde la app, y dos comprobaciones concurrentes las dos verían
-- "no existe".
create unique index uq_alertas_generadas_ocurrencia
  on alertas_generadas(espacio_id, clave_ocurrencia)
  where estado = 'activo';

create index idx_alertas_generadas_bandeja
  on alertas_generadas(espacio_id, created_at desc)
  where estado = 'activo';

-- El índice que usa el despachador: lo que falta por enviar.
create index idx_alertas_generadas_pendientes_envio
  on alertas_generadas(created_at)
  where estado = 'activo' and (push_enviada_at is null or correo_enviado_at is null);

create trigger trg_alertas_generadas_updated_at
  before update on alertas_generadas
  for each row execute function fn_set_updated_at();

alter table alertas_generadas enable row level security;
create policy alertas_generadas_select on alertas_generadas for select
  using (espacio_id = any (fn_espacios_usuario_actual()));
create policy alertas_generadas_update on alertas_generadas for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));
-- Sin policy de INSERT para `authenticated`: las alertas las crea el
-- evaluador (SECURITY DEFINER). Un cliente que pudiera insertar podría
-- fabricarse avisos, y una alerta de "tu tarjeta está al 90%" que el propio
-- cliente escribió no informa de nada.

-- ── Suscripciones de push ────────────────────────────────────────────────

create table suscripciones_push (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),
  usuario_id uuid not null references auth.users(id) on delete cascade,
  -- El endpoint que devuelve el navegador. Es único por dispositivo+navegador.
  endpoint text not null unique,
  -- Claves de cifrado de la suscripción (Web Push, RFC 8291). Sin ellas el
  -- mensaje no se puede cifrar y el navegador lo rechaza.
  p256dh text not null,
  auth text not null,
  user_agent text,
  ultimo_envio_at timestamptz,
  -- Un endpoint caducado (el usuario desinstaló la PWA) devuelve 404/410. Se
  -- cuenta para retirarlo en vez de reintentar cada noche para siempre.
  fallos_consecutivos smallint not null default 0,

  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_suscripciones_push_espacio
  on suscripciones_push(espacio_id) where estado = 'activo';

create trigger trg_suscripciones_push_updated_at
  before update on suscripciones_push
  for each row execute function fn_set_updated_at();

alter table suscripciones_push enable row level security;
-- El usuario solo ve y gestiona SUS dispositivos, no los del resto del
-- espacio: en un espacio compartido, la lista de dispositivos de la pareja no
-- es asunto de nadie más.
create policy suscripciones_push_select on suscripciones_push for select
  using (usuario_id = auth.uid());
create policy suscripciones_push_insert on suscripciones_push for insert
  with check (usuario_id = auth.uid() and espacio_id = any (fn_espacios_usuario_actual()));
create policy suscripciones_push_update on suscripciones_push for update
  using (usuario_id = auth.uid())
  with check (usuario_id = auth.uid());

-- ── Preferencias de canal por usuario ────────────────────────────────────

insert into parametros_catalogo (clave, etiqueta, descripcion, tipo_dato, valor_default, modulo, unidad)
values
  ('alertas.canal.in_app', 'Avisos dentro de la app', 'Mostrar las alertas en la campana de la aplicación', 'booleano', 'true'::jsonb, 'alertas', null),
  ('alertas.canal.push', 'Notificaciones en el teléfono', 'Enviar las alertas como notificación del sistema', 'booleano', 'false'::jsonb, 'alertas', null),
  ('alertas.canal.correo', 'Avisos por correo', 'Enviar las alertas al correo de la cuenta', 'booleano', 'false'::jsonb, 'alertas', null),
  ('alertas.presupuesto_al_limite.pct', 'Aviso: presupuesto al límite', 'Porcentaje de ejecución de una categoría a partir del cual se avisa', 'porcentaje', '90'::jsonb, 'alertas', '%'),
  ('alertas.saldo_bajo.monto', 'Aviso: saldo bajo', 'Monto por debajo del cual se avisa del saldo de una cuenta', 'numero', '1000'::jsonb, 'alertas', 'RD$')
on conflict (clave) do nothing;

-- ── Evaluador ────────────────────────────────────────────────────────────

/**
 * Resuelve un parámetro numérico con la precedencia del sistema:
 * override activo del espacio → default del catálogo global.
 */
create or replace function fn_parametro_numero(p_espacio_id uuid, p_clave text, p_fallback numeric)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select (pe.valor #>> '{}')::numeric
       from parametros_espacio pe
      where pe.espacio_id = p_espacio_id and pe.parametro_clave = p_clave and pe.estado = 'activo'),
    (select (pc.valor_default #>> '{}')::numeric
       from parametros_catalogo pc where pc.clave = p_clave),
    p_fallback
  );
$$;

/**
 * Evalúa las condiciones del catálogo (§5.13) y deja las alertas nuevas en la
 * bandeja.
 *
 * Devuelve cuántas alertas creó. Idempotente: `clave_ocurrencia` + índice
 * único hacen que ejecutarla diez veces el mismo día genere el aviso una vez.
 *
 * De las 8 condiciones del catálogo se implementan las 4 que se pueden evaluar
 * con el esquema que HOY existe y sin inventar datos:
 *
 *   · pago_prestamo_proximo   — `deudas.dia_pago` existe
 *   · corte_tarjeta           — `tarjetas_credito.dia_corte` existe
 *   · utilizacion_alta        — saldo vs límite de tarjeta
 *   · presupuesto_al_limite   — ejecución de una línea contra lo gastado
 *
 * Las otras cuatro (gasto inusual con μ+kσ, suscripción por vencer,
 * conciliación pendiente, meta en riesgo) NO se implementan aquí a propósito:
 * las dos primeras necesitan las plantillas recurrentes con más historial del
 * que hay, y fingirlas produciría avisos falsos. Un motor de alertas que
 * alerta de más se silencia, y entonces tampoco avisa de lo que importa.
 */
create or replace function fn_evaluar_alertas(p_espacio_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_creadas integer := 0;
  v_mes text := to_char(current_date, 'YYYY-MM');
  r record;
begin
  -- 1. Cuota de préstamo próxima ---------------------------------------
  for r in
    select d.id, d.espacio_id, d.nombre, d.dia_pago, d.cuota_fija,
           fn_parametro_numero(d.espacio_id, 'alertas.pago_prestamo_proximo.dias', 3)::int as dias
    from deudas d
    where d.estado = 'activo'
      and d.dia_pago is not null
      and d.saldo_actual > 0
      and (p_espacio_id is null or d.espacio_id = p_espacio_id)
  loop
    -- "Faltan N días o menos para el día de pago de este mes."
    if r.dia_pago - extract(day from current_date)::int between 0 and r.dias then
      insert into alertas_generadas (espacio_id, codigo, severidad, titulo, cuerpo, ruta, clave_ocurrencia)
      values (
        r.espacio_id, 'pago_prestamo_proximo', 'aviso',
        'Se acerca el pago de ' || r.nombre,
        'Tu cuota vence el día ' || r.dia_pago || ' de este mes.',
        '/deudas',
        'pago_prestamo_proximo:' || r.id || ':' || v_mes
      )
      on conflict do nothing;
      if found then v_creadas := v_creadas + 1; end if;
    end if;
  end loop;

  -- 2. Corte de tarjeta próximo -----------------------------------------
  for r in
    select t.id, t.espacio_id, t.alias, t.dia_corte,
           fn_parametro_numero(t.espacio_id, 'alertas.corte_tarjeta.dias', 2)::int as dias
    from tarjetas_credito t
    where t.estado = 'activo'
      and t.dia_corte is not null
      and (p_espacio_id is null or t.espacio_id = p_espacio_id)
  loop
    if r.dia_corte - extract(day from current_date)::int between 0 and r.dias then
      insert into alertas_generadas (espacio_id, codigo, severidad, titulo, cuerpo, ruta, clave_ocurrencia)
      values (
        r.espacio_id, 'corte_tarjeta', 'info',
        'Corte de ' || coalesce(r.alias, 'tu tarjeta'),
        'Lo que compres después del día ' || r.dia_corte || ' entra en el próximo estado de cuenta.',
        '/deudas',
        'corte_tarjeta:' || r.id || ':' || v_mes
      )
      on conflict do nothing;
      if found then v_creadas := v_creadas + 1; end if;
    end if;
  end loop;

  -- 3. Utilización de tarjeta alta --------------------------------------
  -- El saldo NO está en `tarjetas_credito`: la tarjeta es la cara visible de
  -- una `deudas` (0011) y el saldo vive ahí. Sin este join la utilización
  -- saldría siempre nula.
  for r in
    select t.id, t.espacio_id, t.alias, d.saldo_actual, t.limite_credito,
           fn_parametro_numero(t.espacio_id, 'tarjeta.utilizacion.amarillo', 50) as umbral
    from tarjetas_credito t
    join deudas d on d.id = t.deuda_id
    where t.estado = 'activo'
      and d.estado = 'activo'
      and t.limite_credito > 0
      and (p_espacio_id is null or t.espacio_id = p_espacio_id)
  loop
    if (r.saldo_actual / r.limite_credito) * 100 >= r.umbral then
      insert into alertas_generadas (espacio_id, codigo, severidad, titulo, cuerpo, ruta, clave_ocurrencia)
      values (
        r.espacio_id, 'utilizacion_alta', 'critica',
        coalesce(r.alias, 'Tu tarjeta') || ' está al ' ||
          round((r.saldo_actual / r.limite_credito) * 100) || '%',
        'Por encima del ' || round(r.umbral) || '% la utilización empieza a pesar en tu perfil de crédito.',
        '/deudas',
        'utilizacion_alta:' || r.id || ':' || v_mes
      )
      on conflict do nothing;
      if found then v_creadas := v_creadas + 1; end if;
    end if;
  end loop;

  -- 4. Categoría del presupuesto al límite -------------------------------
  for r in
    select
      pl.id, p.espacio_id, c.nombre as categoria, pl.monto_fijo,
      coalesce((
        select sum(m.monto) from movimientos m
        where m.espacio_id = p.espacio_id
          and m.categoria_id = pl.categoria_id
          and m.estado = 'activo'
          and m.tipo = 'gasto'
          and m.fecha::date between p.fecha_inicio and p.fecha_fin
      ), 0) as gastado,
      fn_parametro_numero(p.espacio_id, 'alertas.presupuesto_al_limite.pct', 90) as umbral
    from presupuesto_lineas pl
    join presupuestos p on p.id = pl.presupuesto_id
    join categorias c on c.id = pl.categoria_id
    where pl.estado = 'activo'
      and p.estado = 'activo'
      and p.cerrado = false
      and pl.monto_fijo > 0
      and current_date between p.fecha_inicio and p.fecha_fin
      and (p_espacio_id is null or p.espacio_id = p_espacio_id)
  loop
    if (r.gastado / r.monto_fijo) * 100 >= r.umbral then
      insert into alertas_generadas (espacio_id, codigo, severidad, titulo, cuerpo, ruta, clave_ocurrencia)
      values (
        r.espacio_id, 'presupuesto_al_limite',
        -- Cast explícito: las dos ramas son literales de tipo desconocido, así
        -- que el CASE se resolvería a `text` y no hay conversión implícita de
        -- text a un enum.
        (case when r.gastado >= r.monto_fijo then 'critica' else 'aviso' end)::severidad_alerta,
        r.categoria || ': ' || round((r.gastado / r.monto_fijo) * 100) || '% del presupuesto',
        case when r.gastado >= r.monto_fijo
             then 'Ya pasaste lo que habías presupuestado para esta categoría.'
             else 'Te queda poco margen en esta categoría este mes.' end,
        '/presupuesto',
        'presupuesto_al_limite:' || r.id || ':' || v_mes
      )
      on conflict do nothing;
      if found then v_creadas := v_creadas + 1; end if;
    end if;
  end loop;

  return v_creadas;
end;
$$;

comment on function fn_evaluar_alertas(uuid) is
  'Evalúa las condiciones de §5.13 e inserta en alertas_generadas. Idempotente por clave_ocurrencia.';

-- La app la invoca para su propio espacio; el trabajo nocturno, para todos.
grant execute on function fn_evaluar_alertas(uuid) to authenticated;

-- ── Programación ─────────────────────────────────────────────────────────
--
-- 07:30 UTC = 03:30 en RD. Antes de que nadie abra la app, para que la campana
-- ya tenga lo del día.
create extension if not exists pg_cron;

do $$
begin
  perform cron.unschedule('evaluar-alertas-koontar')
  where exists (select 1 from cron.job where jobname = 'evaluar-alertas-koontar');

  perform cron.schedule(
    'evaluar-alertas-koontar',
    '30 7 * * *',
    $cron$select public.fn_evaluar_alertas(null)$cron$
  );
exception
  when insufficient_privilege or undefined_table then
    raise notice 'pg_cron no disponible: las alertas se evaluarán al abrir la app.';
end;
$$;
