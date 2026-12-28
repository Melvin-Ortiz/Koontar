-- Importar estados: no duplica, no cambia el saldo de hoy al traer historia y se deshace.
\set ana '00000000-0000-0000-0000-00000000000a'
\set beto '00000000-0000-0000-0000-00000000000b'
-- Las pruebas de antes cierran meses; aquí se importa historia.
delete from public.cierres;
create temp table ki as select
  prueba.espacio(:'ana') as e,
  prueba.cuenta(prueba.espacio(:'ana'), 'Popular') as popular,
  prueba.cuenta(prueba.espacio(:'ana'), 'Efectivo') as efectivo,
  prueba.cuenta(prueba.espacio(:'ana'), 'Visa') as visa,
  prueba.categoria(prueba.espacio(:'ana'), 'Supermercado') as super;
grant select on ki to authenticated;

create or replace function prueba.apertura(p uuid) returns numeric language sql security definer as $$
  select pa.importe from public.partidas pa join public.movimientos m on m.id = pa.movimiento_id
  where pa.cuenta_id = p and m.tipo = 'apertura' and m.borrado_en is null;
$$;
create or replace function prueba.fila(n int, dias int, tipo text, monto text, extra jsonb default '{}')
returns jsonb language sql as $$
  select jsonb_build_object('solicitud_id', '00000000-0000-4000-8000-' || lpad(n::text, 12, '0'),
    'tipo', tipo, 'fecha', current_date - dias, 'monto', monto, 'descripcion', 'Fila ' || n,
    'cuenta_id', (select popular from ki)) || extra;
$$;
grant execute on all functions in schema prueba to authenticated;

select prueba.como(:'ana');
create temp table antes as select prueba.saldo((select popular from ki)) as popular,
  prueba.saldo((select efectivo from ki)) as efectivo, prueba.apertura((select popular from ki)) as apertura;

create temp table r1 as select public.importar_movimientos(jsonb_build_object(
  'espacio_id', (select e from ki), 'cuenta_id', (select popular from ki), 'formato', 'pdf',
  'institucion_id', 'do-popular', 'desde', current_date - 60, 'hasta', current_date - 31,
  'saldo_inicial', '100', 'saldo_final', '900',
  'filas', jsonb_build_array(
    prueba.fila(1, 50, 'gasto', '1200.50', jsonb_build_object('categoria_id', (select super from ki))),
    prueba.fila(2, 45, 'ingreso', '3000'),
    prueba.fila(3, 40, 'transferencia', '500', jsonb_build_object('cuenta_destino_id', (select efectivo from ki))),
    prueba.fila(4, 35, 'gasto', 'x')
  ))) as r;
select prueba.ok((select r ->> 'creados' from r1) = '3', 'importa las filas buenas');
select prueba.ok((select r -> 'errores' -> 0 ->> 'fila' from r1) = '3'
  and (select r -> 'errores' -> 0 ->> 'error' from r1) like 'monto_invalido%', 'dice cuál fila falló y por qué');
select prueba.ok(prueba.saldo((select popular from ki)) = (select popular from antes),
  'traer historia no cambia el saldo de hoy');
select prueba.ok(prueba.saldo((select efectivo from ki)) = (select efectivo from antes),
  'ni el de la otra cuenta de una transferencia');
select prueba.ok(prueba.apertura((select popular from ki)) = (select apertura from antes) + 1200.50 - 3000 + 500,
  'el saldo inicial corre hacia atrás');
select prueba.ok((select (r ->> 'historia')::boolean from r1), 'avisa que es historia');
select prueba.ok((select count(*) from public.movimientos where importacion_id = (select (r ->> 'importacion_id')::uuid from r1)) = 3,
  'los movimientos quedan marcados con su importación');

-- El mismo estado otra vez.
create temp table r2 as select public.importar_movimientos(jsonb_build_object(
  'espacio_id', (select e from ki), 'cuenta_id', (select popular from ki), 'formato', 'pdf',
  'filas', jsonb_build_array(prueba.fila(1, 50, 'gasto', '1200.50'), prueba.fila(2, 45, 'ingreso', '3000')))) as r;
select prueba.ok((select r ->> 'creados' from r2) = '0' and (select r ->> 'ya_estaban' from r2) = '2'
  and (select r ->> 'importacion_id' from r2) is null, 'volver a importar no duplica ni deja una importación vacía');

-- Movimientos después del saldo inicial sí cambian el saldo.
create temp table r3 as select public.importar_movimientos(jsonb_build_object(
  'espacio_id', (select e from ki), 'cuenta_id', (select popular from ki), 'formato', 'hoja',
  'hasta', current_date + 5,
  'filas', jsonb_build_array(prueba.fila(5, -2, 'gasto', '250')))) as r;
select prueba.ok(prueba.saldo((select popular from ki)) = (select popular from antes) - 250,
  'lo nuevo sí descuenta');
select prueba.ok(not (select (r ->> 'historia')::boolean from r3)
  and (select (r ->> 'saldo_koontar')::numeric from r3) = (select popular from antes) - 250, 'compara con el banco');

-- Deshacer.
select prueba.ok(public.deshacer_importacion((select (r ->> 'importacion_id')::uuid from r3)) = 1, 'deshace lo nuevo');
select prueba.ok(prueba.saldo((select popular from ki)) = (select popular from antes), 'y el saldo vuelve');
select public.borrar_movimiento(id) from public.movimientos
  where solicitud_id = '00000000-0000-4000-8000-000000000003';
select prueba.ok(public.deshacer_importacion((select (r ->> 'importacion_id')::uuid from r1)) = 2,
  'deshacer respeta lo que ya se borró a mano');
select prueba.ok(prueba.saldo((select popular from ki)) = (select popular from antes) + 500,
  'deshacer no cambia el saldo de hoy, salvo por lo borrado a mano');
select prueba.ok(public.deshacer_importacion((select (r ->> 'importacion_id')::uuid from r1)) = 0, 'deshacer dos veces no hace nada');

-- Lo deshecho se puede volver a importar.
create temp table r4 as select public.importar_movimientos(jsonb_build_object(
  'espacio_id', (select e from ki), 'cuenta_id', (select popular from ki), 'formato', 'pdf',
  'filas', jsonb_build_array(prueba.fila(1, 50, 'gasto', '1200.50')))) as r;
select prueba.ok((select r ->> 'creados' from r4) = '1', 'se vuelve a importar lo que estaba en la papelera');

-- Cuenta nueva creada desde el estado: empieza con el saldo del banco.
create temp table nueva as select public.crear_cuenta(jsonb_build_object(
  'espacio_id', (select e from ki), 'nombre', 'BHD nueva', 'tipo', 'ahorro', 'institucion_id', 'do-bhd')) as id;
create temp table r5 as select public.importar_movimientos(jsonb_build_object(
  'espacio_id', (select e from ki), 'cuenta_id', (select id from nueva), 'formato', 'pdf',
  'desde', current_date - 60, 'hasta', current_date - 31, 'saldo_inicial', '1000.00', 'saldo_final', '1500.00',
  'filas', jsonb_build_array(
    prueba.fila(21, 50, 'gasto', '500') || jsonb_build_object('cuenta_id', (select id from nueva)),
    prueba.fila(22, 40, 'ingreso', '1000') || jsonb_build_object('cuenta_id', (select id from nueva))))) as r;
select prueba.ok((select (r ->> 'saldo_koontar')::numeric from r5) = 1500, 'la cuenta nueva cierra igual que el banco');
-- Y un estado más viejo encaja detrás.
create temp table r6 as select public.importar_movimientos(jsonb_build_object(
  'espacio_id', (select e from ki), 'cuenta_id', (select id from nueva), 'formato', 'pdf',
  'desde', current_date - 91, 'hasta', current_date - 61, 'saldo_inicial', '300', 'saldo_final', '1000',
  'filas', jsonb_build_array(prueba.fila(23, 70, 'ingreso', '700') || jsonb_build_object('cuenta_id', (select id from nueva))))) as r;
select prueba.ok(prueba.apertura((select id from nueva)) = 300, 'el mes anterior deja el saldo inicial que decía ese estado');
select prueba.ok(prueba.saldo((select id from nueva)) = 1500, 'y el saldo de hoy sigue igual');
select public.deshacer_importacion((select (r ->> 'importacion_id')::uuid from r5));
select public.deshacer_importacion((select (r ->> 'importacion_id')::uuid from r6));
select prueba.ok(prueba.saldo((select id from nueva)) = 0, 'deshacer todo deja la cuenta como nueva');

-- Una fila no puede tocar otra cuenta por debajo.
create temp table r7 as select public.importar_movimientos(jsonb_build_object(
  'espacio_id', (select e from ki), 'cuenta_id', (select id from nueva), 'formato', 'pdf',
  'filas', jsonb_build_array(prueba.fila(31, 1, 'gasto', '5')))) as r;
select prueba.ok((select r -> 'errores' -> 0 ->> 'error' from r7) = 'cuenta_invalida', 'cada fila tiene que ser de la cuenta del estado');
select prueba.ok(jsonb_array_length(public.exportar_datos() -> 'espacios' -> 0 -> 'importaciones') >= 1, 'exportar trae las importaciones');

-- Un pase entre cuentas propias se ve en los dos bancos: al importar el segundo, se une.
select public.registrar_movimiento(jsonb_build_object('espacio_id', (select e from ki), 'tipo', 'gasto',
  'cuenta_id', (select popular from ki), 'monto', '800', 'fecha', current_date - 20, 'descripcion', 'Debito por transferencia',
  'categoria_id', (select super from ki), 'solicitud_id', '00000000-0000-4000-8000-000000000900')) as mov \gset pase_
create temp table antes2 as select prueba.saldo((select popular from ki)) as popular;
create temp table r8 as select public.importar_movimientos(jsonb_build_object(
  'espacio_id', (select e from ki), 'cuenta_id', (select id from nueva), 'formato', 'pdf', 'ultimos4', '0021',
  'desde', current_date - 30, 'hasta', current_date - 1, 'saldo_inicial', '50', 'saldo_final', '840',
  'filas', jsonb_build_array(
    prueba.fila(41, 20, 'transferencia', '800', jsonb_build_object('cuenta_destino_id', (select id from nueva), 'unir_a', :'pase_mov')),
    prueba.fila(42, 10, 'gasto', '10') || jsonb_build_object('cuenta_id', (select id from nueva)),
    prueba.fila(43, 10, 'transferencia', '9', jsonb_build_object('cuenta_destino_id', (select id from nueva), 'unir_a', :'pase_mov'))))) as r;
select prueba.ok((select r ->> 'unidos' from r8) = '1' and (select r ->> 'creados' from r8) = '1', 'une el pase y crea lo demás');
select prueba.ok((select r -> 'errores' -> 0 ->> 'error' from r8) = 'no_se_puede_unir', 'no une montos distintos ni dos veces');
select prueba.ok(prueba.saldo((select popular from ki)) = (select popular from antes2), 'la otra cuenta no cambia');
select prueba.ok((select (r ->> 'saldo_koontar')::numeric from r8) = 840, 'la cuenta del estado cuadra con el pase');
select prueba.ok((select tipo from public.movimientos where id = :'pase_mov') = 'transferencia'
  and not exists (select 1 from public.movimiento_categorias where movimiento_id = :'pase_mov'), 'ya no cuenta como gasto');
select public.deshacer_importacion((select (r ->> 'importacion_id')::uuid from r8));
select prueba.ok((select tipo from public.movimientos where id = :'pase_mov') = 'gasto'
  and (select categoria_id from public.movimiento_categorias where movimiento_id = :'pase_mov') = (select super from ki),
  'al deshacer vuelve a ser el gasto que era, con su categoría');
select prueba.ok(prueba.saldo((select popular from ki)) = (select popular from antes2)
  and prueba.saldo((select id from nueva)) = 0, 'y los saldos quedan como antes');

-- No se deshace a medias lo que comparten dos importaciones.
create temp table r9 as select public.importar_movimientos(jsonb_build_object(
  'espacio_id', (select e from ki), 'cuenta_id', (select popular from ki), 'formato', 'pdf',
  'filas', jsonb_build_array(prueba.fila(51, 5, 'gasto', '77')))) as r;
create temp table r10 as select public.importar_movimientos(jsonb_build_object(
  'espacio_id', (select e from ki), 'cuenta_id', (select id from nueva), 'formato', 'pdf',
  'filas', jsonb_build_array(prueba.fila(52, 5, 'transferencia', '77', jsonb_build_object(
    'cuenta_destino_id', (select id from nueva),
    'unir_a', (select id from public.movimientos where solicitud_id = '00000000-0000-4000-8000-000000000051')))))) as r;
select prueba.falla(format($$select public.deshacer_importacion('%s')$$, (select r ->> 'importacion_id' from r9)),
  'comparte_pases', 'primero se deshace la que unió el pase');
select public.deshacer_importacion((select (r ->> 'importacion_id')::uuid from r10));
select prueba.ok(public.deshacer_importacion((select (r ->> 'importacion_id')::uuid from r9)) = 1, 'y después la otra');
reset role;

select prueba.como(:'beto');
select prueba.ok((select count(*) from public.importaciones) = 0, 'Beto no ve importaciones de Ana');
select prueba.falla(format($$select public.importar_movimientos('{"espacio_id":"%s","cuenta_id":"%s","filas":[{}]}')$$,
  (select e from ki), (select popular from ki)), 'sin_acceso', 'Beto no importa en el espacio de Ana');
select prueba.falla(format($$select public.deshacer_importacion('%s')$$, (select r ->> 'importacion_id' from r4)),
  'sin_acceso', 'Beto no deshace importaciones de Ana');
select prueba.falla($$insert into public.importaciones (espacio_id, cuenta_id, formato) values (gen_random_uuid(), gen_random_uuid(), 'pdf')$$,
  'permission denied', 'nadie escribe importaciones a mano');
reset role;
