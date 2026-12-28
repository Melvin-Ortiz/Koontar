-- SAN: pagar mi cuota y anularla si fue por error.
\set ana '00000000-0000-0000-0000-00000000000a'
create temp table ks as select
  prueba.espacio(:'ana') as e,
  prueba.cuenta(prueba.espacio(:'ana'), 'Efectivo') as efectivo;
grant select on ks to authenticated;

select prueba.como(:'ana');
create temp table sn as select public.crear_san(jsonb_build_object(
  'espacio_id', (select e from ks), 'nombre', 'Vecinos', 'cuota', '1000', 'frecuencia', 'mensual',
  'fecha_inicio', current_date, 'participantes', 5, 'mi_turno', 3)) as id;
create temp table antes as select prueba.saldo((select efectivo from ks)) as s;

select public.pagar_cuota_san((select id from sn), 1::smallint, (select efectivo from ks));
select prueba.ok(prueba.saldo((select efectivo from ks)) = (select s from antes) - 1000,
  'pagar la cuota descuenta de la cuenta');

select public.anular_cuota_san((select id from sn), 1::smallint);
select prueba.ok(prueba.saldo((select efectivo from ks)) = (select s from antes),
  'anular la cuota devuelve el saldo');
select prueba.ok(not exists (select 1 from public.san_pagos where san_id = (select id from sn)),
  'la ronda vuelve a quedar sin pagar');
select prueba.falla(format($$select public.anular_cuota_san('%s', 1::smallint)$$, (select id from sn)),
  'cuota_no_pagada', 'no se anula una cuota que no está pagada');

select public.pagar_cuota_san((select id from sn), 1::smallint, (select efectivo from ks));
select prueba.ok(prueba.saldo((select efectivo from ks)) = (select s from antes) - 1000,
  'después de anular se puede volver a pagar');
reset role;

-- Un nombre de 40 letras y uno que ya empieza con "SAN".
select prueba.como(:'ana');
create temp table sn2 as select public.crear_san(jsonb_build_object(
  'espacio_id', (select e from ks), 'nombre', repeat('x', 40), 'cuota', '500', 'frecuencia', 'mensual',
  'fecha_inicio', current_date, 'participantes', 4, 'mi_turno', 1)) as id;
create temp table sn3 as select public.crear_san(jsonb_build_object(
  'espacio_id', (select e from ks), 'nombre', 'SAN de la oficina', 'cuota', '500', 'frecuencia', 'mensual',
  'fecha_inicio', current_date, 'participantes', 4, 'mi_turno', 1)) as id;
reset role;
select prueba.ok((select id from sn2) is not null, 'un SAN con nombre de 40 letras se crea');
select prueba.ok(exists (select 1 from public.cuentas where espacio_id = (select e from ks) and nombre = 'SAN de la oficina'),
  'el nombre no repite SAN');

