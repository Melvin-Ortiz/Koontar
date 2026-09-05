-- Proyección de flujo de caja (§5.12): la parte que tiene que vivir en SQL.
--
-- ── Por qué aquí y no en TypeScript ──────────────────────────────────────
--
-- La fórmula de §5.12 suma tres cosas: recurrentes programados, promedio móvil
-- de los gastos variables y eventos conocidos. Las dos últimas son aritmética
-- sobre datos ya leídos y viven en `src/lib/proyeccion.ts` como función pura.
--
-- La primera NO. Saber cuándo toca la próxima ocurrencia de una plantilla es
-- aritmética de calendario, y esa ya existe en `fn_sumar_periodo` /
-- `fn_proximas_ocurrencias`. Reimplementarla en TypeScript para el gráfico
-- sería exactamente la "lógica de cálculo paralela" que el proyecto prohíbe:
-- el generador nocturno y la proyección acabarían discrepando en los casos
-- raros —el 31 de enero, un año bisiesto— y el usuario vería en el gráfico un
-- cargo que nunca se le va a hacer.
--
-- ── Cuántas ocurrencias pedir ────────────────────────────────────────────
--
-- `fn_proximas_ocurrencias` devuelve las N siguientes, no "las de los próximos
-- N meses". Pedir un número fijo se rompe por los dos lados: 6 se queda corto
-- para una plantilla diaria y 400 hace trabajar de más a una anual. Se calcula
-- por frecuencia, con un margen de dos, y luego se filtra por horizonte.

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
  v_hasta date;
  v_desde date;
begin
  -- El horizonte empieza el día 1 del mes SIGUIENTE: el mes en curso ya tiene
  -- movimientos reales y mezclarlo con una estimación daría una cifra que no es
  -- ni lo gastado ni lo previsto. Mismo criterio que `mesesFuturos()`.
  v_desde := date_trunc('month', current_date)::date + interval '1 month';
  v_hasta := (v_desde + (p_meses || ' months')::interval)::date - 1;

  return query
  with plantillas as (
    select
      pr.id, pr.tipo, pr.monto,
      -- Cuántas ocurrencias hace falta pedir para cubrir el horizonte, con
      -- margen de 2 por si la primera cae antes de que empiece.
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
      -- Solo ingresos y gastos: una transferencia interna no cambia el flujo
      -- total (sale de una cuenta y entra en otra), y un pago de deuda ya se
      -- rechaza al programarse porque el reparto interés/capital cambia cada
      -- cuota (ver 20260823153000).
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
  'Ingresos y gastos recurrentes agregados por mes para el horizonte de proyección (§5.12). Usa fn_proximas_ocurrencias: la aritmética de calendario no se duplica.';

grant execute on function fn_proyeccion_recurrentes(uuid, integer) to authenticated;

/**
 * Gasto medio mensual que NO viene de una plantilla recurrente.
 *
 * Es el "promedio móvil de variables" de §5.12. La resta importa: si se
 * promediara el gasto total, los fijos se contarían dos veces —una en el
 * promedio y otra en los recurrentes proyectados— y la proyección saldría
 * sistemáticamente pesimista.
 *
 * Devuelve también cuántos meses lo sostienen, porque la interfaz declara la
 * confianza al lado del número en vez de fingir precisión.
 */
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
  with por_mes as (
    select to_char(m.fecha::date, 'YYYY-MM') as mes, sum(m.monto) as total
    from movimientos m
    where m.espacio_id = p_espacio_id
      and m.estado = 'activo'
      and m.tipo = 'gasto'
      and m.plantilla_recurrente_id is null
      and m.fecha::date >= (date_trunc('month', current_date) - (p_ventana_meses || ' months')::interval)::date
      and m.fecha::date < date_trunc('month', current_date)::date
    group by 1
  )
  select coalesce(round(avg(total), 2), 0)::numeric, count(*)::integer from por_mes;
$$;

comment on function fn_gasto_variable_promedio(uuid, integer) is
  'Promedio móvil del gasto NO recurrente (§5.12). Excluye los movimientos generados por plantillas para no contarlos dos veces.';

grant execute on function fn_gasto_variable_promedio(uuid, integer) to authenticated;
