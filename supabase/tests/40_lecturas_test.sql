-- Lecturas y trabajos: fechas, disponible, tarjetas, presupuesto con arrastre, eventos,
-- recurrentes, avisos, SAN, metas, búsqueda paginada, exportar y borrar la cuenta.
\set carla '00000000-0000-0000-0000-00000000000c'

-- Fechas
select prueba.ok(public.sumar_periodo('2027-01-10', 'quincenal', 1) = '2027-01-15', 'quincenal: del 10 al 15');
select prueba.ok(public.sumar_periodo('2027-01-15', 'quincenal', 1) = '2027-01-30', 'quincenal: del 15 al 30');
select prueba.ok(public.sumar_periodo('2027-02-15', 'quincenal', 1) = '2027-02-28', 'quincenal: febrero cierra el 28');
select prueba.ok(public.sumar_periodo('2027-01-30', 'quincenal', 1) = '2027-02-15', 'quincenal: del 30 al 15 siguiente');
select prueba.ok(public.sumar_periodo('2027-01-31', 'mensual', 1) = '2027-02-28', 'mensual recorta al fin de mes');
select prueba.ok(public._dia_del_mes('2027-04-10', 31) = '2027-04-30', 'día 31 en abril es el 30');

insert into auth.users (id, email) values (:'carla', 'carla@koontar.test');
select prueba.como(:'carla');
create temp table c as select public.completar_onboarding(jsonb_build_object(
  'pais', 'DO', 'frecuencia_cobro', 'mensual', 'dias_cobro', jsonb_build_array(extract(day from current_date + 10)::int),
  'cuentas', jsonb_build_array(
    jsonb_build_object('nombre', 'Banco', 'tipo', 'banco', 'saldo', '20000'),
    jsonb_build_object('nombre', 'Ahorros', 'tipo', 'ahorro', 'saldo', '50000'),
    jsonb_build_object('nombre', 'Tarjeta', 'tipo', 'tarjeta', 'saldo', '0', 'limite_credito', '30000',
      'dia_corte', extract(day from current_date - 5)::int, 'dia_pago', extract(day from current_date + 2)::int)
  ))) as e;
reset role;
grant select on c to authenticated;
create temp table cc as select (select e from c) as e,
  prueba.cuenta((select e from c), 'Banco') as banco,
  prueba.cuenta((select e from c), 'Ahorros') as ahorros,
  prueba.cuenta((select e from c), 'Tarjeta') as tarjeta,
  prueba.categoria((select e from c), 'Supermercado') as super,
  prueba.categoria((select e from c), 'Luz') as luz;
grant select on cc to authenticated;
select prueba.como(:'carla');

select prueba.ok((select (public.inicio((select e from cc)) ->> 'proximo_cobro')::date) = current_date + 10
  or extract(day from current_date + 10) > 28, 'próximo cobro según el día configurado');
select prueba.ok((public.inicio((select e from cc)) ->> 'saldo_disponible')::numeric = 20000,
  'el disponible solo cuenta efectivo y banco');
select prueba.ok((public.inicio((select e from cc)) ->> 'tiene_movimientos')::boolean = false,
  'sin movimientos todavía (las aperturas no cuentan)');

-- Meta sin cuenta: el dinero apartado sale del disponible.
insert into public.metas (espacio_id, nombre, objetivo, tipo, destacada)
values ((select e from cc), 'Fondo de emergencia', 60000, 'emergencia', true);
select public.mover_meta((select id from public.metas where espacio_id = (select e from cc)), '5000');
select prueba.ok((public.inicio((select e from cc)) ->> 'apartado_metas')::numeric = 5000, 'lo apartado se ve');
select prueba.ok((public.inicio((select e from cc)) ->> 'disponible')::numeric = 15000, 'y sale del disponible');
select prueba.falla(format($$select public.mover_meta('%s', '-9000')$$, (select id from public.metas where espacio_id = (select e from cc))),
  'retiro_mayor_que_apartado', 'no se retira más de lo apartado');
select prueba.falla(format($$select public.mover_meta('%s', '999999999')$$, (select id from public.metas where espacio_id = (select e from cc))),
  'apartado_mayor_que_disponible', 'no se aparta más dinero del que hay');
select prueba.ok(jsonb_array_length(public.inicio((select e from cc)) -> 'metas') = 1, 'Inicio muestra la meta destacada');

-- Mover entre metas: las dos partes o ninguna, y reintentar no duplica.
insert into public.metas (espacio_id, nombre, objetivo, tipo)
values ((select e from cc), 'Viaje', 30000, 'general');
select public.mover_entre_metas(
  (select id from public.metas where espacio_id = (select e from cc) and nombre = 'Fondo de emergencia'),
  (select id from public.metas where espacio_id = (select e from cc) and nombre = 'Viaje'),
  '2000', '00000000-0000-4000-8000-000000000042');
select public.mover_entre_metas(
  (select id from public.metas where espacio_id = (select e from cc) and nombre = 'Fondo de emergencia'),
  (select id from public.metas where espacio_id = (select e from cc) and nombre = 'Viaje'),
  '2000', '00000000-0000-4000-8000-000000000042');
select prueba.ok(public.apartado_meta((select id from public.metas where espacio_id = (select e from cc) and nombre = 'Viaje')) = 2000
  and public.apartado_meta((select id from public.metas where espacio_id = (select e from cc) and nombre = 'Fondo de emergencia')) = 3000,
  'mover entre metas pasa el dinero una sola vez');
select prueba.falla(format($$select public.mover_entre_metas('%s', '%s', '99999', gen_random_uuid())$$,
  (select id from public.metas where espacio_id = (select e from cc) and nombre = 'Viaje'),
  (select id from public.metas where espacio_id = (select e from cc) and nombre = 'Fondo de emergencia')),
  'retiro_mayor_que_apartado', 'no se mueve más de lo apartado');
select prueba.ok(public.apartado_meta((select id from public.metas where espacio_id = (select e from cc) and nombre = 'Fondo de emergencia')) = 3000,
  'y si falla, la otra meta no recibe nada');

-- Tarjeta: compra después del corte no entra en el pago sin intereses.
select public.registrar_movimiento(jsonb_build_object('espacio_id', (select e from cc), 'tipo', 'gasto',
  'fecha', current_date - 10, 'cuenta_id', (select tarjeta from cc), 'monto', '4000', 'categoria_id', (select super from cc)));
select public.registrar_movimiento(jsonb_build_object('espacio_id', (select e from cc), 'tipo', 'gasto',
  'fecha', current_date - 1, 'cuenta_id', (select tarjeta from cc), 'monto', '1500', 'categoria_id', (select super from cc)));
select prueba.ok((public.estado_tarjeta((select tarjeta from cc)) ->> 'deuda')::numeric = 5500, 'deuda total de la tarjeta');
select prueba.ok((public.estado_tarjeta((select tarjeta from cc)) ->> 'pago_sin_intereses')::numeric = 4000,
  'pago para no generar intereses: lo del corte');
select prueba.ok((public.estado_tarjeta((select tarjeta from cc)) ->> 'pago_minimo')::numeric = 200, 'pago mínimo 5 % del corte');
select prueba.ok((public.estado_tarjeta((select tarjeta from cc)) ->> 'disponible')::numeric = 24500, 'crédito disponible');
select public.registrar_movimiento(jsonb_build_object('espacio_id', (select e from cc), 'tipo', 'pago_deuda',
  'fecha', current_date, 'cuenta_id', (select banco from cc), 'cuenta_destino_id', (select tarjeta from cc), 'monto', '1000'));
select prueba.ok((public.estado_tarjeta((select tarjeta from cc)) ->> 'pago_sin_intereses')::numeric = 3000,
  'lo pagado después del corte se descuenta');
select prueba.ok(exists (select 1 from public.eventos((select e from cc), current_date, current_date + 6) where tipo = 'pago_tarjeta'),
  'el pago de la tarjeta aparece en los próximos días');
select prueba.ok((public.inicio((select e from cc)) ->> 'comprometido')::numeric >= 3000,
  'lo comprometido antes del cobro se descuenta del disponible');

-- Presupuesto con arrastre: sobraron 300 el mes pasado en Luz.
insert into public.presupuestos (espacio_id, periodo, categoria_id, monto, arrastre) values
  ((select e from cc), date_trunc('month', current_date - interval '1 month'), (select luz from cc), 2000, true),
  ((select e from cc), date_trunc('month', current_date), (select luz from cc), 2000, true);
select public.registrar_movimiento(jsonb_build_object('espacio_id', (select e from cc), 'tipo', 'gasto',
  'fecha', (date_trunc('month', current_date) - interval '3 days')::date, 'cuenta_id', (select banco from cc),
  'monto', '1700', 'categoria_id', (select luz from cc)));
select prueba.ok((select (l ->> 'arrastre')::numeric from jsonb_array_elements(public.presupuesto_mes((select e from cc), current_date) -> 'lineas') l
  where (l ->> 'categoria_id')::uuid = (select luz from cc)) = 300, 'lo que sobró pasa al mes siguiente');
select prueba.ok((select (l ->> 'disponible')::numeric from jsonb_array_elements(public.presupuesto_mes((select e from cc), current_date) -> 'lineas') l
  where (l ->> 'categoria_id')::uuid = (select luz from cc)) = 2300, 'disponible de la categoría con arrastre');
select prueba.ok(public.copiar_presupuesto((select e from cc), current_date, (current_date + interval '1 month')::date) = 1,
  'copiar el presupuesto al mes siguiente');

-- Resumen coincide con la suma de categorías.
select prueba.ok((public.resumen_periodo((select e from cc), date_trunc('month', current_date)::date, current_date) ->> 'gastos')::numeric
  = (select coalesce(sum((x ->> 'total')::numeric), 0) from jsonb_array_elements(
      public.resumen_periodo((select e from cc), date_trunc('month', current_date)::date, current_date) -> 'categorias') x
     where x ->> 'tipo' = 'gasto'), 'el total de gastos es la suma de sus categorías');

-- Recurrente: genera "por confirmar" sin tocar el saldo; correr dos veces no duplica.
insert into public.recurrentes (espacio_id, tipo, descripcion, monto, cuenta_id, categoria_id, frecuencia, proxima_fecha)
values ((select e from cc), 'gasto', 'Internet', 1800, (select banco from cc), (select luz from cc), 'mensual', current_date - 1);
reset role;
create temp table antes as select public.saldo_cuenta((select banco from cc)) as s;
select public.trabajo_recurrentes();
select public.trabajo_recurrentes();
select prueba.ok((select count(*) from public.movimientos where espacio_id = (select e from cc) and estado = 'por_confirmar') = 1,
  'el recurrente llega una vez, por confirmar');
select prueba.ok(public.saldo_cuenta((select banco from cc)) = (select s from antes), 'por confirmar no descuenta');
select prueba.ok((select proxima_fecha from public.recurrentes where espacio_id = (select e from cc)) = (current_date - 1 + interval '1 month')::date,
  'la plantilla avanza a la próxima fecha');
select prueba.como(:'carla');
select public.confirmar_movimiento((select id from public.movimientos where espacio_id = (select e from cc) and estado = 'por_confirmar'),
  '{"monto":"1850.50"}');
reset role;
select prueba.ok(public.saldo_cuenta((select banco from cc)) = (select s from antes) - 1850.50, 'confirmar con otro monto descuenta ese monto');
select prueba.como(:'carla');

-- SAN: ahorro antes del turno, deuda después.
create temp table san as select public.crear_san(jsonb_build_object('espacio_id', (select e from cc), 'nombre', 'Trabajo',
  'cuota', '2000', 'frecuencia', 'mensual', 'fecha_inicio', current_date - 40, 'participantes', 5, 'mi_turno', 2,
  'nombres', jsonb_build_array('Ana', 'Yo', 'Luis', 'Rosa', 'Pedro'))) as id;
reset role;
grant select on san to authenticated;
select prueba.como(:'carla');
select public.pagar_cuota_san((select id from san), 1::smallint, (select banco from cc));
reset role;
select prueba.ok(public.saldo_cuenta((select cuenta_id from public.sanes where id = (select id from san))) = 2000, 'una cuota pagada es ahorro');
select prueba.como(:'carla');
select public.pagar_cuota_san((select id from san), 2::smallint, (select banco from cc));
select public.recibir_san((select id from san), (select banco from cc));
reset role;
select prueba.ok(public.saldo_cuenta((select cuenta_id from public.sanes where id = (select id from san))) = -6000,
  'después del turno, lo que falta por pagar es deuda');
select prueba.ok((select count(*) from public.san_participantes where san_id = (select id from san)) = 5, 'participantes guardados');
select prueba.como(:'carla');
select prueba.falla(format($$select public.pagar_cuota_san('%s', 1::smallint, '%s')$$, (select id from san), (select banco from cc)),
  'cuota_ya_pagada', 'no se paga dos veces la misma cuota');
select public.marcar_pago_san((select id from san), 1::smallint, 3::smallint, true);
reset role;
select prueba.ok((select count(*) from public.san_pagos where san_id = (select id from san)) = 3, 'quien organiza marca pagos de otros');

-- Avisos: idempotentes.
select public.evaluar_avisos_espacio((select e from cc));
create temp table nav as select count(*) as n from public.avisos where espacio_id = (select e from cc);
select public.evaluar_avisos_espacio((select e from cc));
select prueba.ok((select count(*) from public.avisos where espacio_id = (select e from cc)) = (select n from nav),
  'evaluar dos veces no duplica avisos');
select prueba.ok(exists (select 1 from public.avisos where espacio_id = (select e from cc) and tipo = 'pago_tarjeta'),
  'avisa el pago de la tarjeta');
-- Un tipo de aviso apagado por el dueño no se crea.
insert into public.preferencias_avisos (usuario_id, tipo, activo) values (:'carla', 'pago_tarjeta', false);
delete from public.avisos where espacio_id = (select e from cc) and tipo = 'pago_tarjeta';
select public.evaluar_avisos_espacio((select e from cc));
select prueba.ok(not exists (select 1 from public.avisos where espacio_id = (select e from cc) and tipo = 'pago_tarjeta'),
  'los avisos apagados no se crean');
delete from public.preferencias_avisos where usuario_id = :'carla';
select public.trabajo_avisos();
select prueba.ok((select errores from public.ejecuciones where trabajo = 'avisos' order by id desc limit 1) = 0,
  'el trabajo de avisos corre sin errores');

-- Búsqueda paginada: dos páginas sin huecos ni repetidos.
select prueba.como(:'carla');
create temp table p1 as select public.buscar_movimientos((select e from cc), '{"limite": 3}') as r;
create temp table p2 as select public.buscar_movimientos((select e from cc), jsonb_build_object('limite', 100,
  'cursor', (select (r -> 'filas' -> 2) from p1))) as r;
select prueba.ok(((select r from p1) ->> 'hay_mas')::boolean, 'la primera página avisa que hay más');
select prueba.ok(jsonb_array_length((select r -> 'filas' from p1)) + jsonb_array_length((select r -> 'filas' from p2))
  = (select count(*) from public.movimientos where espacio_id = (select e from cc) and tipo <> 'apertura' and borrado_en is null),
  'las páginas juntas traen todos los movimientos');
select prueba.ok(jsonb_array_length((public.buscar_movimientos((select e from cc), '{"texto": "Internet"}') -> 'filas')) = 1,
  'buscar por texto');
select prueba.ok((public.buscar_movimientos((select e from cc), jsonb_build_object('id',
  (select r -> 'filas' -> 0 ->> 'id' from p1))) -> 'filas' -> 0 ->> 'id') = (select r -> 'filas' -> 0 ->> 'id' from p1),
  'leer un movimiento por id');
select prueba.ok(jsonb_array_length((public.buscar_movimientos((select e from cc), jsonb_build_object('cuenta_id', (select tarjeta from cc))) -> 'filas')) = 3,
  'filtrar por cuenta');

-- Patrimonio e indicadores
select prueba.ok(jsonb_array_length(public.patrimonio_historial((select e from cc), 6)) = 6, 'historial de seis meses');
select prueba.ok((public.indicadores((select e from cc)) ->> 'credito_limite')::numeric = 30000, 'indicadores de crédito');
-- Lo que debes en patrimonio es lo mismo que la deuda total: solo cuentan las deudas.
select prueba.ok((public.indicadores((select e from cc)) ->> 'pasivos')::numeric
  = (public.indicadores((select e from cc)) ->> 'deuda_total')::numeric, 'lo que debes es la deuda total');

-- Archivar con destino mueve el saldo.
select public.archivar_cuenta((select ahorros from cc), (select banco from cc));
reset role;
select prueba.ok(public.saldo_cuenta((select ahorros from cc)) = 0, 'al archivar, el saldo pasa al destino');

-- Borrar la cuenta: hay plazo; al vencer se borra todo.
select prueba.como(:'carla');
select public.pedir_borrado();
reset role;
update public.perfiles set borrar_desde = now() - interval '1 minute' where usuario_id = :'carla';
select public.trabajo_limpieza();
select prueba.ok(not exists (select 1 from public.espacios where id = (select e from cc)), 'borrar la cuenta borra su espacio');
select prueba.ok(not exists (select 1 from auth.users where id = :'carla'), 'y su usuario');
