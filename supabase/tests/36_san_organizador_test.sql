-- SAN en que quien organiza se queda una ronda: 4 personas, 5 pagos.
\set ana '00000000-0000-0000-0000-00000000000a'
create temp table kx as select
  prueba.espacio(:'ana') as e,
  prueba.cuenta(prueba.espacio(:'ana'), 'Efectivo') as efectivo;
grant select on kx to authenticated;

select prueba.como(:'ana');
-- Participo: la primera ronda es de quien organiza y mi turno 2 cae en la ronda 3.
create temp table x1 as select public.crear_san(jsonb_build_object(
  'espacio_id', (select e from kx), 'nombre', 'Con extra', 'cuota', '1000', 'frecuencia', 'mensual',
  'fecha_inicio', current_date, 'participantes', 4, 'mi_turno', 2, 'ronda_extra', 'primera')) as id;
select prueba.ok((select count(*) from public.eventos((select e from kx), current_date, current_date + 200)
  where ref_id = (select id from x1) and tipo = 'cuota_san') = 5, 'cuatro personas pagan cinco cuotas');
select prueba.ok((select monto from public.eventos((select e from kx), current_date, current_date + 200)
  where ref_id = (select id from x1) and tipo = 'turno_san') = 4000, 'mi turno sigue siendo de cuatro cuotas');
select prueba.ok((select fecha from public.eventos((select e from kx), current_date, current_date + 200)
  where ref_id = (select id from x1) and tipo = 'turno_san')
  = public.sumar_periodo(current_date, 'mensual', 2), 'con la primera ronda ajena, mi turno se corre una');

create temp table a1 as select prueba.saldo((select efectivo from kx)) as s;
select public.pagar_cuota_san((select id from x1), 1::smallint, (select efectivo from kx));
select prueba.ok(prueba.saldo((select efectivo from kx)) = (select s from a1) - 1000, 'pago la cuota del organizador');
select prueba.ok((select m.tipo from public.movimientos m join public.san_pagos p on p.movimiento_id = m.id
  where p.san_id = (select id from x1) and p.ronda = 1) = 'gasto', 'la cuota del organizador es un gasto');
select public.pagar_cuota_san((select id from x1), 5::smallint, (select efectivo from kx));
select prueba.ok((select m.tipo from public.movimientos m join public.san_pagos p on p.movimiento_id = m.id
  where p.san_id = (select id from x1) and p.ronda = 5) = 'transferencia', 'las demás siguen siendo ahorro');
select prueba.falla(format($$select public.pagar_cuota_san('%s', 6::smallint, '%s')$$,
  (select id from x1), (select efectivo from kx)), 'ronda_invalida', 'no hay sexta ronda');
select public.anular_cuota_san((select id from x1), 1::smallint);
select prueba.ok(prueba.saldo((select efectivo from kx)) = (select s from a1) - 1000, 'anular la del organizador la devuelve');
select prueba.falla(format($$select public.cobrar_ronda_san('%s', '%s')$$,
  (select id from x1), (select efectivo from kx)), 'ronda_invalida', 'quien no organiza no cobra esa ronda');

-- Organizo y también tengo un turno: esa ronda no la pago y cobro tres cuotas.
create temp table x2 as select public.crear_san(jsonb_build_object(
  'espacio_id', (select e from kx), 'nombre', 'Organizo', 'cuota', '1000', 'frecuencia', 'mensual',
  'fecha_inicio', current_date, 'participantes', 4, 'mi_turno', 1, 'organizo', true, 'ronda_extra', 'ultima')) as id;
select prueba.ok((select count(*) from public.eventos((select e from kx), current_date, current_date + 200)
  where ref_id = (select id from x2) and tipo = 'cuota_san') = 4, 'mi propia ronda no la pago');
select prueba.falla(format($$select public.pagar_cuota_san('%s', 5::smallint, '%s')$$,
  (select id from x2), (select efectivo from kx)), 'ronda_invalida', 'no me pago a mí');
select public.marcar_pago_san((select id from x2), 5::smallint, 3::smallint, true);
create temp table a2 as select prueba.saldo((select efectivo from kx)) as s;
create temp table m2 as select public.cobrar_ronda_san((select id from x2), (select efectivo from kx)) as id;
select prueba.ok(prueba.saldo((select efectivo from kx)) = (select s from a2) + 3000, 'cobro las cuotas de los otros tres');
select prueba.falla(format($$select public.cobrar_ronda_san('%s', '%s')$$,
  (select id from x2), (select efectivo from kx)), 'san_ya_recibido', 'no se cobra dos veces');
select public.borrar_movimiento((select id from m2));
select prueba.ok(exists (select 1 from public.eventos((select e from kx), current_date, current_date + 200)
  where ref_id = (select id from x2) and titulo like 'Tu ronda%'), 'si borro el cobro, vuelve a esperar');

-- Pagar desde una cuenta en dólares: sale el equivalente y al SAN llega la cuota.
select public.fijar_tasa((select e from kx), 'USD', '50');
create temp table du as select public.crear_cuenta(jsonb_build_object('espacio_id', (select e from kx),
  'nombre', 'Dólares SAN', 'tipo', 'banco', 'moneda', 'USD', 'saldo', '100')) as id;
select public.pagar_cuota_san((select id from x2), 1::smallint, (select id from du));
select prueba.ok(prueba.saldo((select id from du)) = 80, 'mil pesos a 50 son veinte dólares');

-- Un SAN sin ronda del organizador queda igual que siempre.
create temp table x3 as select public.crear_san(jsonb_build_object(
  'espacio_id', (select e from kx), 'nombre', 'Normal', 'cuota', '1000', 'frecuencia', 'mensual',
  'fecha_inicio', current_date, 'participantes', 4, 'mi_turno', 2)) as id;
select prueba.ok((select count(*) from public.eventos((select e from kx), current_date, current_date + 200)
  where ref_id = (select id from x3) and tipo = 'cuota_san') = 4, 'sin ronda extra, tantas cuotas como personas');
reset role;
