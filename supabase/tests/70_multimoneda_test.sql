-- Gastar en cualquier moneda, viajes, tarjetas en dos monedas y lo que te deben.
\set ana '00000000-0000-0000-0000-00000000000a'
\set beto '00000000-0000-0000-0000-00000000000b'
delete from public.cierres;
create temp table m as select
  prueba.espacio(:'ana') as e, prueba.espacio(:'beto') as eb,
  prueba.cuenta(prueba.espacio(:'ana'), 'Popular') as popular,
  prueba.cuenta(prueba.espacio(:'ana'), 'Dólares') as dolares,
  prueba.cuenta(prueba.espacio(:'ana'), 'Visa') as visa,
  prueba.cuenta(prueba.espacio(:'beto'), 'Billetera') as billetera,
  prueba.categoria(prueba.espacio(:'ana'), 'Supermercado') as super,
  public.hoy_espacio(prueba.espacio(:'ana')) as hoy;
grant select on m to authenticated, anon;
update public.espacios set tasa_automatica = true where id = (select e from m);
delete from public.tasas_cambio where espacio_id = (select e from m);
insert into public.tasas_cambio (espacio_id, moneda, fecha, tasa) select e, 'USD', hoy - 60, 60 from m;

create or replace function prueba.gasto(p jsonb) returns uuid language sql as $$
  select public.registrar_movimiento(jsonb_build_object('espacio_id', (select e from m), 'solicitud_id', gen_random_uuid(),
    'tipo', 'gasto', 'fecha', (select hoy from m), 'cuenta_id', (select popular from m), 'categoria_id', (select super from m)) || p);
$$;
grant execute on function prueba.gasto(jsonb) to authenticated;

-- ---------------------------------------------------------------- monto original
select prueba.como(:'ana');
create temp table antes as select public.resumen_periodo((select e from m), (select hoy from m), (select hoy from m)) ->> 'gastos' as g;
create temp table a1 as select prueba.gasto('{"monto":"1700","moneda_original":"MXN","monto_original":"500","descripcion":"Tacos"}') as id;
create or replace view pg_temp.f1 as select public.buscar_movimientos((select e from m), jsonb_build_object('id', (select id from a1))) -> 'filas' -> 0 as f;
select prueba.ok((select f ->> 'moneda_original' from pg_temp.f1) = 'MXN' and (select f ->> 'monto_original' from pg_temp.f1) = '500.00',
  'el gasto recuerda lo que decía el recibo');
select prueba.ok((select f -> 'partidas' -> 0 ->> 'importe' from pg_temp.f1) = '-1700.00', 'y la cuenta baja lo que cobró el banco');
select prueba.ok((public.resumen_periodo((select e from m), (select hoy from m), (select hoy from m)) ->> 'gastos')::numeric
  = (select g::numeric from antes) + 1700, 'los totales siguen en la moneda principal');
select public.editar_movimiento((select id from a1), jsonb_build_object('cuenta_id', (select popular from m), 'monto', '1700', 'categoria_id', (select super from m), 'nota', 'x'));
select prueba.ok((select f ->> 'monto_original' from pg_temp.f1) = '500.00', 'una app de antes no lo borra al cambiar la nota');
select public.editar_movimiento((select id from a1), jsonb_build_object('cuenta_id', (select popular from m), 'monto', '900', 'categoria_id', (select super from m)));
select prueba.ok((select f ->> 'moneda_original' from pg_temp.f1) is null, 'pero sí al cambiar el monto: ya no es ese recibo');
select public.editar_movimiento((select id from a1), jsonb_build_object('cuenta_id', (select popular from m), 'monto', '900', 'categoria_id', (select super from m), 'moneda_original', 'EUR', 'monto_original', '12.50'));
select prueba.ok((select f ->> 'moneda_original' from pg_temp.f1) = 'EUR', 'al editar se puede poner');
select prueba.ok((select moneda_original from public.movimientos where id = prueba.gasto('{"monto":"100","moneda_original":"DOP","monto_original":"100"}')) is null,
  'en la moneda de la cuenta no se guarda nada aparte');
select prueba.falla($$select prueba.gasto('{"monto":"100","moneda_original":"ZZZ","monto_original":"1"}')$$, 'moneda_invalida', 'una moneda que no existe no entra');
select prueba.falla($$select prueba.gasto('{"monto":"100","moneda_original":"EUR"}')$$, 'monto_requerido', 'ni sin monto');
select prueba.falla($$update public.movimientos set monto_original = 1$$, 'permission denied', 'nadie lo cambia por fuera');

-- ---------------------------------------------------------------- viajes
create temp table v1 as select public.guardar_viaje(jsonb_build_object('espacio_id', (select e from m), 'nombre', 'Nueva York', 'moneda', 'USD',
  'presupuesto', '1000', 'desde', (select hoy - 2 from m), 'hasta', (select hoy + 4 from m))) as id;
select prueba.gasto(jsonb_build_object('monto', '1830', 'moneda_original', 'USD', 'monto_original', '30', 'viaje_id', (select id from v1)));
select prueba.gasto(jsonb_build_object('monto', '20', 'cuenta_id', (select dolares from m), 'viaje_id', (select id from v1)));
select prueba.gasto(jsonb_build_object('monto', '600', 'viaje_id', (select id from v1)));
create temp table r1 as select public.resumen_viajes((select e from m), (select id from v1)) -> 0 as r;
select prueba.ok((select r ->> 'gastado' from r1) = '60.00', 'suma el recibo en dólares, la cuenta en dólares y el gasto en pesos con la tasa');
select prueba.ok((select r ->> 'gastado_base' from r1)::numeric = 1830 + 20 * 60 + 600 and (select (r ->> 'gastos')::int from r1) = 3, 'y lo que fue en pesos');
select prueba.ok((select r -> 'categorias' -> 0 ->> 'total' from r1) = '60.00', 'el reparto por categoría cuadra');
select prueba.ok(jsonb_array_length(public.buscar_movimientos((select e from m), jsonb_build_object('viaje_id', (select id from v1))) -> 'filas') = 3, 'se listan sus gastos');
create temp table v2 as select public.guardar_viaje(jsonb_build_object('espacio_id', (select e from m), 'nombre', 'Bogotá', 'moneda', 'COP',
  'desde', (select hoy from m), 'hasta', (select hoy from m))) as id;
select prueba.gasto(jsonb_build_object('monto', '100', 'viaje_id', (select id from v2)));
select prueba.ok((public.resumen_viajes((select e from m), (select id from v2)) -> 0 ->> 'sin_tasa')::int = 1, 'sin tasa, lo dice en vez de inventar');
select prueba.ok(public.poner_tasa_del_dia((select e from m), 'COP', '0.0153'), 'la moneda de un viaje recibe su tasa del día');
select prueba.ok((select origen from public.tasas_cambio where espacio_id = (select e from m) and moneda = 'COP') = 'mercado', 'y se sabe que no es del Banco Central');
select prueba.falla(format('select public.guardar_viaje(%L)', jsonb_build_object('espacio_id', (select e from m), 'nombre', 'x', 'moneda', 'USD', 'desde', '2026-02-01', 'hasta', '2026-01-01')), 'fechas_viaje', 'no se regresa antes de salir');
select prueba.falla(format('select public.guardar_viaje(%L)', jsonb_build_object('espacio_id', (select e from m), 'nombre', ' ', 'moneda', 'USD', 'desde', '2026-02-01', 'hasta', '2026-02-02')), 'nombre_requerido', 'el viaje lleva nombre');
select public.borrar_viaje((select id from v2));
select prueba.ok((select count(*) from public.viajes) = 1, 'un viaje se borra');
select prueba.ok(exists (select 1 from public.movimientos where espacio_id = (select e from m) and viaje_id is null and borrado_en is null), 'y sus gastos se quedan');
reset role;

-- ---------------------------------------------------------------- tarjeta en dos monedas
select prueba.como(:'ana');
create temp table lado as select public.agregar_lado_tarjeta((select visa from m), '{"moneda":"USD","saldo":"150","limite_credito":"1000"}') as id;
select prueba.ok((select tarjeta_id = (select visa from m) and moneda = 'USD' and dia_corte = 20 and dia_pago = 15 from public.cuentas where id = (select id from lado)),
  'el lado en dólares hereda corte y pago');
select prueba.ok((select saldo from public.saldos((select e from m)) where cuenta_id = (select id from lado)) = -150, 'y lleva su propia deuda');
select prueba.falla(format('select public.agregar_lado_tarjeta(%L, %L)', (select visa from m), '{"moneda":"USD","saldo":"1"}'), 'tarjeta_ya_unida', 'un solo lado por moneda');
select prueba.falla(format('select public.unir_tarjetas(%L, %L)', (select visa from m), (select popular from m)), 'tarjetas_no_se_unen', 'solo se juntan tarjetas');
select public.separar_tarjeta((select visa from m));
select prueba.ok((select tarjeta_id from public.cuentas where id = (select id from lado)) is null, 'se separan');
select public.unir_tarjetas((select id from lado), (select visa from m));
select prueba.ok((select tarjeta_id from public.cuentas where id = (select id from lado)) = (select visa from m), 'y al juntarlas manda la de la moneda principal, sin importar el orden');

-- ---------------------------------------------------------------- me deben
create temp table p0 as select saldo from public.saldos((select e from m)) where cuenta_id = (select popular from m);
create temp table i0 as select (public.indicadores((select e from m)) ->> 'activos')::numeric as a,
  (public.resumen_periodo((select e from m), (select hoy from m), (select hoy from m)) ->> 'gastos')::numeric as g,
  (public.resumen_periodo((select e from m), (select hoy from m), (select hoy from m)) ->> 'ingresos')::numeric as i;
create temp table d1 as select public.anotar_me_deben(jsonb_build_object('espacio_id', (select e from m), 'solicitud_id', '00000000-0000-4000-8000-00000000deb1',
  'fecha', (select hoy from m), 'cuenta_id', (select popular from m), 'total', '3000', 'mi_parte', '1000', 'categoria_id', (select super from m), 'descripcion', 'Cena',
  'fecha_pago', (select hoy + 5 from m), 'partes', '[{"persona":"Luis","monto":"1000"},{"persona":"Rosa","monto":"1000"}]'::jsonb)) as ids;
select prueba.ok((select jsonb_array_length(ids) from d1) = 3, 'una cena entre tres: tu gasto y lo de cada quien');
select prueba.ok((select saldo from public.saldos((select e from m)) where cuenta_id = (select popular from m)) = (select saldo - 3000 from p0), 'de la cuenta salieron los 3,000');
select prueba.ok((public.resumen_periodo((select e from m), (select hoy from m), (select hoy from m)) ->> 'gastos')::numeric = (select g + 1000 from i0), 'pero gastaste 1,000');
select prueba.ok((public.indicadores((select e from m)) ->> 'activos')::numeric = (select a - 1000 from i0), 'y tu patrimonio baja solo tu parte');
select prueba.ok((select fecha_vencimiento from public.cuentas where nombre = 'Luis') = (select hoy + 5 from m), 'queda para cuándo');
select prueba.ok(public.anotar_me_deben(jsonb_build_object('espacio_id', (select e from m), 'solicitud_id', '00000000-0000-4000-8000-00000000deb1',
  'fecha', (select hoy from m), 'cuenta_id', (select popular from m), 'total', '3000', 'mi_parte', '1000', 'categoria_id', (select super from m),
  'partes', '[{"persona":"Luis","monto":"1000"},{"persona":"Rosa","monto":"1000"}]'::jsonb)) = (select ids from d1), 'mandarlo dos veces no duplica');
select public.anotar_me_deben(jsonb_build_object('espacio_id', (select e from m), 'cuenta_id', null, 'total', '500', 'partes', '[{"persona":" luis ","monto":"500"}]'::jsonb));
select prueba.ok((select saldo from public.saldos((select e from m)) s join public.cuentas c on c.id = s.cuenta_id where c.nombre = 'Luis') = 1500, 'la misma persona suma, aunque la escriba distinto, y sirve para lo que ya debía');
select public.registrar_movimiento(jsonb_build_object('espacio_id', (select e from m), 'tipo', 'transferencia', 'monto', '1500',
  'cuenta_id', (select id from public.cuentas where nombre = 'Luis'), 'cuenta_destino_id', (select popular from m)));
select prueba.ok((select saldo from public.saldos((select e from m)) s join public.cuentas c on c.id = s.cuenta_id where c.nombre = 'Luis') = 0
  and (public.resumen_periodo((select e from m), (select hoy from m), (select hoy from m)) ->> 'ingresos')::numeric = (select i from i0), 'al pagarte queda en cero y no es un ingreso');
select prueba.falla(format('select public.anotar_me_deben(%L)', jsonb_build_object('espacio_id', (select e from m), 'cuenta_id', (select popular from m), 'total', '100', 'mi_parte', '10',
  'partes', '[{"persona":"Luis","monto":"80"}]'::jsonb)), 'division_no_cuadra', 'las partes tienen que sumar el total');
select prueba.falla(format('select public.anotar_me_deben(%L)', jsonb_build_object('espacio_id', (select e from m), 'total', '100', 'partes', '[]'::jsonb)), 'persona_requerida', 'y tiene que haber alguien');
select prueba.ok(jsonb_array_length(public.exportar_datos() -> 'espacios' -> 0 -> 'viajes') = 1, 'los viajes salen al exportar');
reset role;

-- ---------------------------------------------------------------- lo ajeno, ni verlo
select prueba.como(:'beto');
select prueba.ok((select count(*) from public.viajes) = 0, 'otra persona no ve los viajes');
select prueba.falla(format('select public.resumen_viajes(%L)', (select e from m)), 'sin_acceso', 'ni su resumen');
select prueba.falla(format('select public.borrar_viaje(%L)', (select id from v1)), 'sin_acceso', 'ni los borra');
select prueba.falla(format('select public.separar_tarjeta(%L)', (select visa from m)), 'sin_acceso', 'ni toca sus tarjetas');
select prueba.falla(format('select public.anotar_me_deben(%L)', jsonb_build_object('espacio_id', (select e from m), 'total', '1', 'partes', '[{"persona":"x","monto":"1"}]'::jsonb)), 'sin_acceso', 'ni anota en su espacio');
select prueba.falla(format('select public.registrar_movimiento(%L)', jsonb_build_object('espacio_id', (select eb from m), 'tipo', 'gasto', 'monto', '1',
  'cuenta_id', (select billetera from m), 'viaje_id', (select id from v1))), 'viaje_invalido', 'ni cuelga gastos en un viaje ajeno');
select prueba.falla(format('select public.anotar_me_deben(%L)', jsonb_build_object('espacio_id', (select eb from m), 'cuenta_id', (select popular from m), 'total', '1', 'partes', '[{"persona":"x","monto":"1"}]'::jsonb)), 'cuenta_invalida', 'ni usa la cuenta de otro');
reset role;
