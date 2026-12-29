-- Los totales se comprueban contra las partidas, por otro camino: lo que entró, lo que se gastó,
-- los saldos y el patrimonio tienen que contar la misma historia.
\set dora '00000000-0000-0000-0000-00000000000d'
insert into auth.users (id, email) values (:'dora', 'dora@koontar.test');
select prueba.como(:'dora');
create temp table d as select public.completar_onboarding(jsonb_build_object(
  'pais', 'DO', 'frecuencia_cobro', 'mensual', 'dias_cobro', jsonb_build_array(28),
  'cuentas', jsonb_build_array(
    jsonb_build_object('nombre', 'Banco', 'tipo', 'banco', 'saldo', '50000'),
    jsonb_build_object('nombre', 'Efectivo', 'tipo', 'efectivo', 'saldo', '3000'),
    jsonb_build_object('nombre', 'Tarjeta', 'tipo', 'tarjeta', 'saldo', '0', 'limite_credito', '40000',
      'dia_corte', 5, 'dia_pago', 25)
  ))) as e;
reset role;
grant select on d to authenticated;
create temp table dd as select e, public.hoy_espacio(e) as hoy, prueba.cuenta(e, 'Banco') as banco,
  prueba.cuenta(e, 'Efectivo') as efectivo, prueba.cuenta(e, 'Tarjeta') as tarjeta,
  prueba.categoria(e, 'Supermercado') as super, prueba.categoria(e, 'Sueldo') as sueldo from d;
grant select on dd to authenticated;
select prueba.como(:'dora');

create function pg_temp.anota(p_tipo text, p_monto text, p_extra jsonb default '{}') returns uuid language sql as $$
  select public.registrar_movimiento(jsonb_build_object('espacio_id', e, 'solicitud_id', gen_random_uuid(),
    'tipo', p_tipo, 'monto', p_monto, 'fecha', hoy, 'cuenta_id', banco) || p_extra) from dd;
$$;
create function pg_temp.mes() returns jsonb language sql as $$
  select public.resumen_periodo(e, date_trunc('month', hoy)::date, hoy) from dd;
$$;

-- Un ingreso sin categoría entra; no se gasta.
select pg_temp.anota('ingreso', '42500');
select prueba.ok((pg_temp.mes() ->> 'ingresos')::numeric = 42500, 'un ingreso sin categoría suma en lo que entró');
select prueba.ok((pg_temp.mes() ->> 'gastos')::numeric = 0, 'y no cuenta como gasto');
select prueba.ok((select (s -> -1 ->> 'ingresos')::numeric = 42500 and (s -> -1 ->> 'gastos')::numeric = 0
  from (select public.serie_mensual(e, 2) s from dd) x), 'igual en la serie de los meses');
select prueba.ok((select (b -> 'dias' -> hoy::text ->> 'ingresos')::numeric = 42500 and (b -> 'dias' -> hoy::text ->> 'gastos')::numeric = 0
  from (select public.buscar_movimientos(e) b, hoy from dd) x), 'igual en el total del día');
select prueba.ok((select jsonb_array_length(public.presupuesto_mes(e, hoy) -> 'lineas') = 0 from dd), 'y no gasta presupuesto');
select prueba.ok((select (public.presupuesto_mes(e, hoy) ->> 'por_asignar')::numeric = 42500 from dd), 'es dinero por asignar');

-- Mil centavos raros: cien movimientos de todo tipo.
select setseed(0.42);
select case (n % 6)
  when 0 then pg_temp.anota('gasto', round((random() * 900 + 0.01)::numeric, 2)::text, (select jsonb_build_object('categoria_id', super) from dd))
  when 1 then pg_temp.anota('gasto', round((random() * 900 + 0.01)::numeric, 2)::text, (select jsonb_build_object('cuenta_id', tarjeta) from dd))
  when 2 then pg_temp.anota('ingreso', round((random() * 900 + 0.01)::numeric, 2)::text, (select jsonb_build_object('categoria_id', sueldo) from dd))
  when 3 then pg_temp.anota('ingreso', round((random() * 900 + 0.01)::numeric, 2)::text, (select jsonb_build_object('cuenta_id', efectivo) from dd))
  when 4 then pg_temp.anota('transferencia', round((random() * 90 + 0.01)::numeric, 2)::text, (select jsonb_build_object('cuenta_destino_id', efectivo) from dd))
  else pg_temp.anota('pago_deuda', round((random() * 90 + 1)::numeric, 2)::text, (select jsonb_build_object('cuenta_destino_id', tarjeta, 'interes', '0.37') from dd))
end from generate_series(1, 100) n;
reset role;

create temp table real as
select coalesce(sum(p.importe_base) filter (where m.tipo = 'ingreso'), 0) as entro,
  -coalesce(sum(p.importe_base) filter (where m.tipo in ('gasto', 'pago_deuda')), 0) as gasto,
  coalesce(sum(p.importe_base) filter (where m.tipo = 'transferencia'), 0) as movido
from public.movimientos m join public.partidas p on p.movimiento_id = m.id, dd
where m.espacio_id = dd.e and m.tipo <> 'apertura' and m.borrado_en is null;
grant select on real to authenticated;
select prueba.como(:'dora');
select prueba.ok((pg_temp.mes() ->> 'ingresos')::numeric = entro, 'lo que entró sale de las partidas') from real;
select prueba.ok((pg_temp.mes() ->> 'gastos')::numeric = gasto, 'lo gastado también, con los intereses') from real;
select prueba.ok(movido = 0, 'una transferencia no crea ni pierde dinero') from real;
select prueba.ok((select sum(valor_base) from public.saldos((select e from dd))) = 53000 + entro - gasto,
  'el patrimonio cambia justo por lo que entró menos lo gastado') from real;
select prueba.ok((select (s -> -1 ->> 'neto') is null and
  (s -> -1 ->> 'ingresos')::numeric - (s -> -1 ->> 'gastos')::numeric = entro - gasto
  from (select public.serie_mensual(e, 1) s from dd) x), 'la serie dice lo mismo que el resumen') from real;
reset role;
