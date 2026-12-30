-- Un SAN que ya va por la mitad: se anota como está, sin mover el dinero de hoy.
\set ana '00000000-0000-0000-0000-00000000000a'
create temp table ks as select
  prueba.espacio(:'ana') as e,
  prueba.cuenta(prueba.espacio(:'ana'), 'Efectivo') as efectivo;
grant select on ks to authenticated;
select prueba.como(:'ana');
create temp table s0 as select prueba.saldo((select efectivo from ks)) as s;

-- Van 4 de 10, pagué las 4 y todavía no me toca.
create temp table e1 as select public.crear_san(jsonb_build_object(
  'espacio_id', (select e from ks), 'nombre', 'A medias', 'cuota', '5000', 'frecuencia', 'mensual',
  'fecha_inicio', (current_date - interval '4 months')::date + 1, 'participantes', 10, 'mi_turno', 7,
  'van', 4, 'pagadas', 4)) as id;
select prueba.ok(prueba.saldo((select efectivo from ks)) = (select s from s0), 'anotar lo de antes no toca el efectivo');
select prueba.ok(prueba.saldo((select cuenta_id from public.sanes where id = (select id from e1))) = 20000,
  'las cuatro cuotas quedan como ahorro');
select prueba.ok((select count(*) from public.san_pagos where san_id = (select id from e1)) = 40, 'todos al día hasta la ronda 4');
select prueba.ok((select recibido_en from public.sanes where id = (select id from e1)) is null, 'aún no recibo');
select public.pagar_cuota_san((select id from e1), 5::smallint, (select efectivo from ks));
select prueba.ok(prueba.saldo((select efectivo from ks)) = (select s from s0) - 5000, 'la siguiente sí sale de mi dinero');
select prueba.falla(format($$select public.anular_cuota_san('%s', 2::smallint)$$, (select id from e1)),
  'cuota_de_antes', 'una cuota de antes no se devuelve a ninguna cuenta');

-- Van 4 de 5, ya recibí en la ronda 2 y debo una atrasada.
create temp table e2 as select public.crear_san(jsonb_build_object(
  'espacio_id', (select e from ks), 'nombre', 'Ya recibí', 'cuota', '1000', 'frecuencia', 'mensual',
  'fecha_inicio', (current_date - interval '4 months')::date + 1, 'participantes', 5, 'mi_turno', 2,
  'van', 4, 'pagadas', 3, 'recibido', true)) as id;
select prueba.ok(prueba.saldo((select cuenta_id from public.sanes where id = (select id from e2))) = -2000,
  'recibí 5,000 y pagué 3,000: debo 2,000');
select prueba.ok((select count(*) from public.san_pagos where san_id = (select id from e2) and turno = 2) = 3, 'me falta la cuarta');
select prueba.ok((select recibido_en < current_date from public.sanes where id = (select id from e2)), 'recibí en el pasado');
select prueba.falla(format($$select public.recibir_san('%s', '%s')$$, (select id from e2), (select efectivo from ks)),
  'san_ya_recibido', 'no se recibe dos veces');

-- La primera ronda fue del organizador: esa cuota no es ahorro.
create temp table e3 as select public.crear_san(jsonb_build_object(
  'espacio_id', (select e from ks), 'nombre', 'Con extra', 'cuota', '1000', 'frecuencia', 'mensual',
  'fecha_inicio', (current_date - interval '3 months')::date + 1, 'participantes', 4, 'mi_turno', 4,
  'ronda_extra', 'primera', 'van', 3, 'pagadas', 3)) as id;
select prueba.ok(prueba.saldo((select cuenta_id from public.sanes where id = (select id from e3))) = 2000, 'tres pagadas, dos ahorradas');

-- Organizo, con turno, y ya cobré mi ronda.
create temp table e4 as select public.crear_san(jsonb_build_object(
  'espacio_id', (select e from ks), 'nombre', 'Mío', 'cuota', '1000', 'frecuencia', 'mensual',
  'fecha_inicio', (current_date - interval '3 months')::date + 1, 'participantes', 4, 'mi_turno', 4,
  'organizo', true, 'ronda_extra', 'primera', 'van', 3, 'pagadas', 2, 'cobrada', true)) as id;
select prueba.ok((select array_agg(ronda order by ronda) from public.san_pagos
  where san_id = (select id from e4) and turno = 4) = '{2,3}', 'mi propia ronda no me la pago');
select prueba.falla(format($$select public.cobrar_ronda_san('%s', '%s')$$, (select id from e4), (select efectivo from ks)),
  'san_ya_recibido', 'mi ronda ya estaba cobrada');

-- Uno nuevo sigue igual.
create temp table e5 as select public.crear_san(jsonb_build_object(
  'espacio_id', (select e from ks), 'nombre', 'Nuevo', 'cuota', '1000', 'frecuencia', 'mensual',
  'fecha_inicio', current_date, 'participantes', 4, 'mi_turno', 4)) as id;
select prueba.ok((select count(*) from public.san_pagos where san_id = (select id from e5)) = 0
  and prueba.saldo((select cuenta_id from public.sanes where id = (select id from e5))) = 0, 'uno nuevo empieza en cero');
reset role;
