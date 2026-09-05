-- Tres funciones de esta fase razonan en UTC. Los usuarios no viven en UTC.
--
-- ── El fallo, por tercera vez en este proyecto ───────────────────────────
--
-- Supabase corre el servidor en UTC. `current_date` es, por tanto, la fecha en
-- UTC — y en República Dominicana (UTC−4) desde las 20:00 ya es el día
-- siguiente. `fn_evaluar_alertas` se comió esta lección entera: una cuota que
-- vencía HOY no generaba su aviso si el usuario abría la app por la noche. La
-- migración `20260824000000` lo corrigió uniendo con `espacios.timezone` y dejó
-- media página escrita explicando por qué.
--
-- Las tres funciones que arregla esta migración se escribieron el mismo día que
-- se leyó aquella nota y aun así repitieron el patrón:
--
--   fn_proyeccion_recurrentes   `date_trunc('month', current_date)`
--   fn_gasto_variable_promedio  `date_trunc('month', current_date)`
--   fn_kakeibo_por_grupo        `m.fecha::date`, que castea en la zona del servidor
--
-- Consecuencias concretas:
--
--   * El día 31 a partir de las 20:00 locales, la proyección arranca un mes más
--     tarde de lo que debe y se salta el mes siguiente entero.
--   * El promedio móvil de gasto variable corta el mes cuatro horas antes,
--     así que los gastos de la última noche de cada mes caen en el mes que no
--     es — y con ellos, el promedio sobre el que se proyecta.
--   * En la vista Kakeibo, un gasto anotado el 31 a las 21:00 aparece en el mes
--     siguiente.
--
-- ── El arreglo, idéntico al de las alertas ───────────────────────────────
--
-- Unir con `espacios` y calcular el "hoy" de cada espacio con
-- `now() at time zone coalesce(e.timezone, 'UTC')`. El `coalesce` cubre
-- espacios anteriores al campo: para ellos el comportamiento no cambia, que es
-- lo correcto — no se puede adivinar dónde vive alguien que nunca lo dijo.

create or replace function fn_proyeccion_recurrentes(
  p_espacio_id uuid,
  p_meses integer default 6
)
returns table (mes text, tipo tipo_movimiento, total numeric)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_hoy date;
  v_hasta date;
  v_desde date;
begin
  -- El "hoy" del ESPACIO, no el del servidor.
  select (now() at time zone coalesce(e.timezone, 'UTC'))::date
    into v_hoy
    from espacios e where e.id = p_espacio_id;

  -- Un espacio que no existe (o que la RLS oculta) no proyecta nada.
  if v_hoy is null then
    return;
  end if;

  -- El horizonte empieza el día 1 del mes SIGUIENTE: el mes en curso ya tiene
  -- movimientos reales y mezclarlo con una estimación daría una cifra que no es
  -- ni lo gastado ni lo previsto. Mismo criterio que `mesesFuturos()`.
  v_desde := (date_trunc('month', v_hoy) + interval '1 month')::date;
  v_hasta := (v_desde + (p_meses || ' months')::interval)::date - 1;

  return query
  with plantillas as (
    select
      pr.id, pr.tipo, pr.monto,
      (case pr.frecuencia
        when 'diaria'     then p_meses * 31
        when 'semanal'    then p_meses * 5
        when 'quincenal'  then p_meses * 3
        when 'mensual'    then p_meses
        when 'bimestral'  then ceil(p_meses / 2.0)
        when 'trimestral' then ceil(p_meses / 3.0)
        when 'semestral'  then ceil(p_meses / 6.0)
        when 'anual'      then ceil(p_meses / 12.0)
       end)::integer / greatest(pr.intervalo, 1) + 2 as cuantas
    from plantillas_recurrentes pr
    where pr.espacio_id = p_espacio_id
      and pr.estado = 'activo'
      and pr.activa
      and pr.tipo in ('ingreso', 'gasto')
  ),
  ocurrencias as (
    select p.tipo, p.monto, o.fecha
    from plantillas p
    cross join lateral fn_proximas_ocurrencias(p.id, greatest(p.cuantas, 1)) o
    where o.fecha between v_desde and v_hasta
  )
  select to_char(o.fecha, 'YYYY-MM') as mes, o.tipo, sum(o.monto) as total
  from ocurrencias o
  group by 1, 2
  order by 1, 2;
end;
$$;

comment on function fn_proyeccion_recurrentes(uuid, integer) is
  'Ingresos y gastos recurrentes agregados por mes para el horizonte de proyección (§5.12), en la zona horaria del espacio. Usa fn_proximas_ocurrencias: la aritmética de calendario no se duplica.';

create or replace function fn_gasto_variable_promedio(
  p_espacio_id uuid,
  p_ventana_meses integer default 6
)
returns table (promedio numeric, meses_con_datos integer)
language sql
stable
security invoker
set search_path = public
as $$
  with hoy as (
    select (now() at time zone coalesce(e.timezone, 'UTC'))::date as d,
           coalesce(e.timezone, 'UTC') as tz
      from espacios e where e.id = p_espacio_id
  ),
  por_mes as (
    -- `m.fecha at time zone h.tz` convierte el instante a la hora de pared del
    -- espacio ANTES de recortar el mes. Sin esto, un gasto del día 31 por la
    -- noche cuenta para el mes siguiente y desvía el promedio de los dos.
    select to_char((m.fecha at time zone h.tz)::date, 'YYYY-MM') as mes, sum(m.monto) as total
    from movimientos m
    cross join hoy h
    where m.espacio_id = p_espacio_id
      and m.estado = 'activo'
      and m.tipo = 'gasto'
      and m.plantilla_recurrente_id is null
      and (m.fecha at time zone h.tz)::date
          >= (date_trunc('month', h.d) - (p_ventana_meses || ' months')::interval)::date
      and (m.fecha at time zone h.tz)::date < date_trunc('month', h.d)::date
    group by 1
  )
  select coalesce(round(avg(total), 2), 0)::numeric, count(*)::integer from por_mes;
$$;

comment on function fn_gasto_variable_promedio(uuid, integer) is
  'Promedio móvil del gasto NO recurrente (§5.12), recortado por meses en la zona horaria del espacio. Excluye los movimientos generados por plantillas para no contarlos dos veces.';

create or replace function fn_kakeibo_por_grupo(
  p_espacio_id uuid,
  p_desde date,
  p_hasta date
)
returns table (grupo grupo_kakeibo, total numeric, movimientos integer)
language sql
stable
security invoker
set search_path = public
as $$
  with zona as (
    select coalesce(e.timezone, 'UTC') as tz from espacios e where e.id = p_espacio_id
  ),
  grupos as (
    select unnest(enum_range(null::grupo_kakeibo)) as grupo
  ),
  gastos as (
    select k.grupo, sum(m.monto) as total, count(*)::integer as movimientos
    from movimientos m
    join kakeibo_grupo_por_categoria k
      on k.categoria_id = m.categoria_id
     and k.espacio_id = m.espacio_id
     and k.estado = 'activo'
    cross join zona z
    where m.espacio_id = p_espacio_id
      and m.estado = 'activo'
      and m.tipo = 'gasto'
      -- El día del movimiento en la zona del espacio, no en la del servidor.
      and (m.fecha at time zone z.tz)::date between p_desde and p_hasta
    group by k.grupo
  )
  select g.grupo, coalesce(x.total, 0)::numeric, coalesce(x.movimientos, 0)
  from grupos g
  left join gastos x on x.grupo = g.grupo
  order by g.grupo;
$$;

comment on function fn_kakeibo_por_grupo(uuid, date, date) is
  'Gasto por grupo Kakeibo en un rango, recortado en la zona horaria del espacio. Devuelve los cuatro grupos siempre, incluso con cero.';
