-- Transacciones programadas / recurrentes (§5.1.3, gastos fijos).
--
-- Ref: PENDIENTES.md §1.F y §3. La deuda documentada avisaba de que la
-- recurrencia NO es un booleano en `movimientos`, y tenía razón: un booleano
-- no sabe cuándo toca la próxima, ni cuándo termina, ni permite cambiar el
-- importe del alquiler sin reescribir el pasado. Va como plantilla.
--
-- ── Dónde vive la aritmética de fechas ───────────────────────────────────
--
-- En SQL, no en TypeScript, y a propósito. La generación tiene que ocurrir sin
-- que nadie abra la app (pg_cron), así que el cálculo de "cuándo toca la
-- siguiente" vive obligatoriamente aquí. Reimplementarlo en TS para pintar el
-- calendario crearía exactamente la "lógica de cálculo paralela" que el
-- proyecto prohíbe: dos motores que empiezan de acuerdo y divergen en el
-- primer 31 de enero. El calendario llama a `fn_proximas_ocurrencias`.
--
-- ── Sobre el día 31 ──────────────────────────────────────────────────────
--
-- Una plantilla mensual con `dia_mes = 31` no puede caer el 31 de febrero. Se
-- ajusta al último día del mes, que es lo que hacen los bancos con los débitos
-- automáticos, y —esto es lo importante— el ajuste NO se propaga: marzo vuelve
-- al 31. Guardar la fecha ajustada como base haría que una domiciliación del
-- 31 se desplazara al 28 para siempre tras el primer febrero.

create type frecuencia_recurrencia as enum (
  'diaria', 'semanal', 'quincenal', 'mensual', 'bimestral', 'trimestral', 'semestral', 'anual'
);

-- 'automatica': el movimiento se inserta solo el día que toca.
-- 'sugerida':   se propone y espera confirmación del usuario.
--
-- Existen las dos porque son casos honestamente distintos. El alquiler que se
-- paga religiosamente el 1 es 'automatica'. La factura de la luz, que varía
-- cada mes, es 'sugerida': insertar un importe inventado descuadraría el saldo
-- real de la cuenta, y un saldo equivocado es peor que un recordatorio.
create type modo_generacion_recurrente as enum ('automatica', 'sugerida');

create table plantillas_recurrentes (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references espacios(id),

  -- Qué movimiento genera. Mismas columnas que `movimientos` porque la
  -- plantilla es literalmente el molde de uno.
  tipo tipo_movimiento not null,
  descripcion text not null,
  monto numeric(14,2) not null check (monto > 0),
  categoria_id uuid references categorias(id),
  cuenta_origen_id uuid references cuentas(id),
  cuenta_destino_id uuid references cuentas(id),
  tarjeta_id uuid references tarjetas_credito(id),
  deuda_id uuid references deudas(id),
  es_hormiga boolean not null default false,
  es_extraordinario boolean not null default false,

  -- Cada cuándo.
  frecuencia frecuencia_recurrencia not null,
  -- "cada N veces la frecuencia": intervalo 2 + frecuencia mensual = bimestral
  -- expresado de otra forma. Permite "cada 3 semanas" sin inventar un enum.
  intervalo smallint not null default 1 check (intervalo between 1 and 60),
  -- Día del mes para las frecuencias mensuales y superiores (1-31).
  dia_mes smallint check (dia_mes is null or (dia_mes between 1 and 31)),
  -- Día de la semana para diaria/semanal/quincenal (0=domingo, ISO de Postgres).
  dia_semana smallint check (dia_semana is null or (dia_semana between 0 and 6)),

  fecha_inicio date not null,
  -- null = indefinida. Un alquiler no tiene fecha de fin conocida.
  fecha_fin date,
  -- Fecha de la PRÓXIMA ocurrencia pendiente. Es caché, no verdad: la mantiene
  -- el generador. Existe para que el trabajo diario haga un índice-scan en vez
  -- de recalcular todas las plantillas del sistema.
  proxima_fecha date not null,
  ultima_generacion timestamptz,

  modo_generacion modo_generacion_recurrente not null default 'sugerida',
  activa boolean not null default true,

  estado estado_registro not null default 'activo',
  fecha_estado timestamptz,
  motivo_estado text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint chk_plantillas_recurrentes_fechas check (fecha_fin is null or fecha_fin >= fecha_inicio),

  -- Los mismos invariantes estructurales que `movimientos`: si la plantilla
  -- pudiera describir un movimiento imposible, el fallo aparecería meses
  -- después, de madrugada, dentro del trabajo programado.
  constraint chk_plantillas_gasto_medio_pago check (
    tipo <> 'gasto' or num_nonnulls(cuenta_origen_id, tarjeta_id) = 1
  ),
  constraint chk_plantillas_ingreso_cuenta check (
    tipo <> 'ingreso' or (cuenta_destino_id is not null and cuenta_origen_id is null)
  ),
  constraint chk_plantillas_transferencia_cuentas check (
    tipo <> 'transferencia_interna'
    or (cuenta_origen_id is not null and cuenta_destino_id is not null
        and cuenta_origen_id <> cuenta_destino_id)
  ),
  constraint chk_plantillas_pago_deuda_cuenta check (
    tipo <> 'pago_deuda' or (cuenta_origen_id is not null and deuda_id is not null
                             and cuenta_destino_id is null)
  ),
  constraint chk_plantillas_ajuste_cuenta check (
    tipo <> 'ajuste' or (cuenta_origen_id is not null and cuenta_destino_id is null)
  ),
  constraint chk_plantillas_tarjeta_solo_gasto check (tarjeta_id is null or tipo = 'gasto'),
  constraint chk_plantillas_deuda_solo_pago check (deuda_id is null or tipo = 'pago_deuda'),

  -- `pago_deuda` exige separar interés y capital (0006), y ese reparto cambia
  -- en cada cuota según el saldo pendiente: una plantilla no puede fijarlo de
  -- antemano sin mentir. Se excluye del alcance en vez de generar cuotas con
  -- un reparto incorrecto que descuadraría la amortización.
  constraint chk_plantillas_sin_pago_deuda check (tipo <> 'pago_deuda')
);

create index idx_plantillas_recurrentes_espacio
  on plantillas_recurrentes(espacio_id) where estado = 'activo';
-- El índice que usa el trabajo diario: "plantillas activas que ya vencieron".
create index idx_plantillas_recurrentes_pendientes
  on plantillas_recurrentes(proxima_fecha)
  where estado = 'activo' and activa = true;

create trigger trg_plantillas_recurrentes_updated_at
  before update on plantillas_recurrentes
  for each row execute function fn_set_updated_at();

-- Vínculo del movimiento con la plantilla que lo creó. `on delete set null`:
-- si la plantilla se borra, el movimiento ya ocurrido sigue siendo real y solo
-- deja de anunciarse como recurrente.
alter table movimientos
  add column plantilla_recurrente_id uuid references plantillas_recurrentes(id) on delete set null;

create index idx_movimientos_plantilla_recurrente
  on movimientos(plantilla_recurrente_id) where plantilla_recurrente_id is not null;

-- RLS: patrón uniforme espacio_id.
alter table plantillas_recurrentes enable row level security;
create policy plantillas_recurrentes_select on plantillas_recurrentes for select
  using (espacio_id = any (fn_espacios_usuario_actual()));
create policy plantillas_recurrentes_insert on plantillas_recurrentes for insert
  with check (espacio_id = any (fn_espacios_usuario_actual()));
create policy plantillas_recurrentes_update on plantillas_recurrentes for update
  using (espacio_id = any (fn_espacios_usuario_actual()))
  with check (espacio_id = any (fn_espacios_usuario_actual()));

-- ── Aritmética de la recurrencia ─────────────────────────────────────────

/**
 * Suma un periodo a una fecha según la frecuencia y el intervalo.
 *
 * `p_ancla_dia_mes` es el día que el usuario eligió, NO el día de `p_desde`.
 * Es la diferencia entre una domiciliación del 31 que en febrero cae el 28 y
 * vuelve al 31 en marzo, y una que se queda en el 28 para siempre.
 */
create or replace function fn_sumar_periodo(
  p_desde date,
  p_frecuencia frecuencia_recurrencia,
  p_intervalo smallint,
  p_ancla_dia_mes smallint default null
)
returns date
language plpgsql
immutable
set search_path = public
as $$
declare
  v_meses integer;
  v_base date;
  v_ultimo_dia smallint;
begin
  if p_frecuencia = 'diaria' then
    return p_desde + (p_intervalo || ' days')::interval;
  elsif p_frecuencia = 'semanal' then
    return p_desde + (p_intervalo * 7 || ' days')::interval;
  elsif p_frecuencia = 'quincenal' then
    return p_desde + (p_intervalo * 14 || ' days')::interval;
  end if;

  v_meses := case p_frecuencia
    when 'mensual' then 1
    when 'bimestral' then 2
    when 'trimestral' then 3
    when 'semestral' then 6
    when 'anual' then 12
  end * p_intervalo;

  -- Se avanza desde el día 1 y luego se coloca el día ancla. Avanzar
  -- directamente desde el 31 dejaría que Postgres recortara a fin de mes y ese
  -- recorte se arrastraría en el siguiente salto.
  v_base := date_trunc('month', p_desde)::date + (v_meses || ' months')::interval;
  v_ultimo_dia := extract(day from (date_trunc('month', v_base) + interval '1 month - 1 day'))::smallint;

  return v_base + (least(coalesce(p_ancla_dia_mes, extract(day from p_desde)::smallint),
                         v_ultimo_dia) - 1 || ' days')::interval;
end;
$$;

comment on function fn_sumar_periodo(date, frecuencia_recurrencia, smallint, smallint) is
  'Siguiente fecha según frecuencia/intervalo. El día ancla no se degrada tras un mes corto.';

/**
 * Proyecta las próximas N ocurrencias de una plantilla.
 *
 * Es la ÚNICA fuente de fechas futuras: la interfaz del calendario la consulta
 * en vez de recalcular la recurrencia en TypeScript.
 */
create or replace function fn_proximas_ocurrencias(p_plantilla_id uuid, p_cantidad integer default 6)
returns table (fecha date)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  p record;
  v_fecha date;
  i integer := 0;
begin
  select * into p from plantillas_recurrentes
  where id = p_plantilla_id and estado = 'activo';

  if not found then return; end if;

  v_fecha := p.proxima_fecha;

  while i < greatest(p_cantidad, 0) loop
    exit when p.fecha_fin is not null and v_fecha > p.fecha_fin;
    fecha := v_fecha;
    return next;
    v_fecha := fn_sumar_periodo(v_fecha, p.frecuencia, p.intervalo, p.dia_mes);
    i := i + 1;
  end loop;
end;
$$;

/**
 * Genera los movimientos vencidos de las plantillas automáticas.
 *
 * Devuelve cuántos generó. Lo invoca pg_cron a diario y también la app cuando
 * el usuario entra (una plantilla vencida ayer debe aparecer sin esperar al
 * trabajo nocturno).
 *
 * Solo genera 'automatica'. Las 'sugerida' se muestran como propuestas y las
 * confirma el usuario desde la pantalla de Programadas — este trabajo nunca
 * inventa un importe que no ocurrió.
 *
 * `while` y no un `insert ... select`: una plantilla parada tres meses debe
 * generar las tres ocurrencias que se perdió, no una sola. El tope de 60
 * iteraciones por plantilla evita que una plantilla diaria olvidada durante
 * dos años intente crear 700 movimientos en una sola pasada.
 */
create or replace function fn_generar_movimientos_recurrentes(p_espacio_id uuid default null)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  p record;
  v_fecha date;
  v_generados integer := 0;
  v_vueltas integer;
begin
  for p in
    select * from plantillas_recurrentes
    where estado = 'activo'
      and activa = true
      and modo_generacion = 'automatica'
      and proxima_fecha <= current_date
      and (p_espacio_id is null or espacio_id = p_espacio_id)
  loop
    v_fecha := p.proxima_fecha;
    v_vueltas := 0;

    while v_fecha <= current_date
      and (p.fecha_fin is null or v_fecha <= p.fecha_fin)
      and v_vueltas < 60
    loop
      insert into movimientos (
        espacio_id, tipo, fecha, monto, descripcion,
        categoria_id, cuenta_origen_id, cuenta_destino_id, tarjeta_id,
        es_hormiga, es_extraordinario, plantilla_recurrente_id
      ) values (
        p.espacio_id, p.tipo, v_fecha::timestamptz, p.monto, p.descripcion,
        p.categoria_id, p.cuenta_origen_id, p.cuenta_destino_id, p.tarjeta_id,
        p.es_hormiga, p.es_extraordinario, p.id
      );

      v_generados := v_generados + 1;
      v_fecha := fn_sumar_periodo(v_fecha, p.frecuencia, p.intervalo, p.dia_mes);
      v_vueltas := v_vueltas + 1;
    end loop;

    update plantillas_recurrentes
    set proxima_fecha = v_fecha,
        ultima_generacion = now(),
        -- Llegó a su fin: se desactiva en vez de quedarse vencida para siempre.
        activa = case when fecha_fin is not null and v_fecha > fecha_fin then false else activa end
    where id = p.id;
  end loop;

  return v_generados;
end;
$$;

comment on function fn_generar_movimientos_recurrentes(uuid) is
  'Inserta los movimientos vencidos de las plantillas automáticas. Sin argumento recorre todos los espacios (pg_cron); con espacio_id, solo ese (llamada de la app).';

-- ── Programación diaria ──────────────────────────────────────────────────
--
-- 03:05 UTC = 23:05 en RD, antes que la purga de la papelera (03:15) para que
-- lo generado hoy no compita con el barrido de lo anulado.
--
-- El trabajo corre como el propietario del job, sin sesión de usuario, así que
-- `fn_espacios_usuario_actual()` devolvería vacío y la RLS de `movimientos`
-- bloquearía el insert. Por eso el job llama a un envoltorio SECURITY DEFINER.
create extension if not exists pg_cron;

create or replace function fn_generar_recurrentes_programado()
returns integer
language sql
security definer
set search_path = public
as $$
  select fn_generar_movimientos_recurrentes(null);
$$;

revoke execute on function fn_generar_recurrentes_programado() from public, anon, authenticated;

do $$
begin
  perform cron.unschedule('generar-recurrentes-koontar')
  where exists (select 1 from cron.job where jobname = 'generar-recurrentes-koontar');

  perform cron.schedule(
    'generar-recurrentes-koontar',
    '5 3 * * *',
    $cron$select public.fn_generar_recurrentes_programado()$cron$
  );
exception
  when insufficient_privilege or undefined_table then
    raise notice 'pg_cron no disponible: las recurrentes se generarán al abrir la app.';
end;
$$;
