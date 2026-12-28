-- El libro: cada tipo de movimiento, multimoneda, divisiones, idempotencia, edición,
-- papelera, periodos cerrados y el invariante "saldo = suma de partidas".
\set ana '00000000-0000-0000-0000-00000000000a'
create temp table k as select
  prueba.espacio(:'ana') as e,
  prueba.cuenta(prueba.espacio(:'ana'), 'Efectivo') as efectivo,
  prueba.cuenta(prueba.espacio(:'ana'), 'Popular') as popular,
  prueba.cuenta(prueba.espacio(:'ana'), 'Dólares') as dolares,
  prueba.cuenta(prueba.espacio(:'ana'), 'Visa') as visa,
  prueba.categoria(prueba.espacio(:'ana'), 'Supermercado') as super,
  prueba.categoria(prueba.espacio(:'ana'), 'Colmado y comida') as colmado,
  prueba.categoria(prueba.espacio(:'ana'), 'Sueldo') as sueldo;
grant select on k to authenticated;

create or replace function prueba.saldo(p uuid) returns numeric language sql security definer as $$
  select public.saldo_cuenta(p);
$$;
grant execute on function prueba.saldo(uuid) to authenticated;

-- Saldos iniciales del onboarding.
select prueba.ok(prueba.saldo((select efectivo from k)) = 2500, 'apertura de efectivo');
select prueba.ok(prueba.saldo((select popular from k)) = 40000.50, 'apertura del banco con centavos');
select prueba.ok(prueba.saldo((select dolares from k)) = 300, 'apertura en dólares');
select prueba.ok(prueba.saldo((select visa from k)) = -12000, 'la tarjeta nace como deuda (negativo)');
select prueba.ok((select importe_base from public.partidas where cuenta_id = (select dolares from k)) = 18150,
  'la apertura en dólares se convierte con la tasa del onboarding');
select prueba.ok((select count(*) from public.cuentas where espacio_id = (select e from k) and principal) = 1,
  'una sola cuenta principal');

select prueba.como(:'ana');
create temp table m (nombre text, id uuid);

-- Gasto
insert into m select 'super', public.registrar_movimiento(jsonb_build_object(
  'espacio_id', (select e from k), 'tipo', 'gasto', 'fecha', current_date, 'cuenta_id', (select popular from k),
  'monto', '1250.75', 'categoria_id', (select super from k), 'comercio', 'Sirena',
  'solicitud_id', '11111111-1111-1111-1111-111111111111'));
select prueba.ok(prueba.saldo((select popular from k)) = 40000.50 - 1250.75, 'el gasto resta');

-- Idempotencia: misma solicitud, mismo id y sin duplicar.
select prueba.ok(public.registrar_movimiento(jsonb_build_object(
  'espacio_id', (select e from k), 'tipo', 'gasto', 'fecha', current_date, 'cuenta_id', (select popular from k),
  'monto', '1250.75', 'categoria_id', (select super from k),
  'solicitud_id', '11111111-1111-1111-1111-111111111111')) = (select id from m where nombre = 'super'),
  'repetir la solicitud devuelve el mismo movimiento');
select prueba.ok(prueba.saldo((select popular from k)) = 40000.50 - 1250.75, 'y no descuenta dos veces');

-- Ingreso
insert into m select 'sueldo', public.registrar_movimiento(jsonb_build_object(
  'espacio_id', (select e from k), 'tipo', 'ingreso', 'fecha', current_date, 'cuenta_id', (select popular from k),
  'monto', '35000', 'categoria_id', (select sueldo from k)));
select prueba.ok(prueba.saldo((select popular from k)) = 40000.50 - 1250.75 + 35000, 'el ingreso suma');

-- Validaciones
select prueba.falla(format($$select public.registrar_movimiento('{"espacio_id":"%s","tipo":"gasto","cuenta_id":"%s","monto":"0"}')$$,
  (select e from k), (select popular from k)), 'monto_invalido', 'monto cero no');
select prueba.falla(format($$select public.registrar_movimiento('{"espacio_id":"%s","tipo":"gasto","cuenta_id":"%s","monto":"-5"}')$$,
  (select e from k), (select popular from k)), 'monto_invalido', 'gasto negativo no');
select prueba.falla(format($$select public.registrar_movimiento('{"espacio_id":"%s","tipo":"gasto","cuenta_id":"%s","monto":"1.234"}')$$,
  (select e from k), (select popular from k)), 'monto_invalido', 'tres decimales no');
select prueba.falla(format($$select public.registrar_movimiento('{"espacio_id":"%s","tipo":"gasto","cuenta_id":"%s","monto":"10","categoria_id":"%s"}')$$,
  (select e from k), (select popular from k), (select sueldo from k)), 'categoria_invalida',
  'un gasto no va en una categoría de ingreso');
select prueba.falla(format($$select public.registrar_movimiento('{"espacio_id":"%s","tipo":"apertura","cuenta_id":"%s","monto":"10"}')$$,
  (select e from k), (select popular from k)), 'tipo_invalido', 'la app no crea aperturas sueltas');

-- Sin categoría va a "Sin categoría".
insert into m select 'sincat', public.registrar_movimiento(jsonb_build_object(
  'espacio_id', (select e from k), 'tipo', 'gasto', 'fecha', current_date, 'cuenta_id', (select efectivo from k), 'monto', '100'));
select prueba.ok((select c.sistema from public.movimiento_categorias x join public.categorias c on c.id = x.categoria_id
  where x.movimiento_id = (select id from m where nombre = 'sincat')) = 'sin_categoria', 'sin categoría explícita');

-- Transferencia en la misma moneda: no es gasto.
insert into m select 'transf', public.registrar_movimiento(jsonb_build_object(
  'espacio_id', (select e from k), 'tipo', 'transferencia', 'fecha', current_date,
  'cuenta_id', (select popular from k), 'cuenta_destino_id', (select efectivo from k), 'monto', '3000'));
select prueba.ok(prueba.saldo((select efectivo from k)) = 2500 - 100 + 3000, 'la transferencia entra al destino');
select prueba.ok(not exists (select 1 from public.movimiento_categorias where movimiento_id = (select id from m where nombre = 'transf')),
  'una transferencia no se clasifica como gasto');

-- Transferencia entre monedas: el importe que llega es obligatorio.
select prueba.falla(format($$select public.registrar_movimiento('{"espacio_id":"%s","tipo":"transferencia","cuenta_id":"%s","cuenta_destino_id":"%s","monto":"6100"}')$$,
  (select e from k), (select popular from k), (select dolares from k)), 'monto_requerido', 'entre monedas hace falta lo que llega');
insert into m select 'cambio', public.registrar_movimiento(jsonb_build_object(
  'espacio_id', (select e from k), 'tipo', 'transferencia', 'fecha', current_date,
  'cuenta_id', (select popular from k), 'cuenta_destino_id', (select dolares from k), 'monto', '6100', 'monto_destino', '100'));
select prueba.ok(prueba.saldo((select dolares from k)) = 400, 'compra de dólares suma 100 US$');
select prueba.ok((select sum(importe_base) from public.partidas where movimiento_id = (select id from m where nombre = 'cambio')) = 0,
  'un cambio de moneda cuadra en moneda base');

-- Gasto en dólares: usa la tasa vigente.
insert into m select 'usd', public.registrar_movimiento(jsonb_build_object(
  'espacio_id', (select e from k), 'tipo', 'gasto', 'fecha', current_date, 'cuenta_id', (select dolares from k),
  'monto', '10', 'categoria_id', (select super from k)));
select prueba.ok((select importe_base from public.movimiento_categorias where movimiento_id = (select id from m where nombre = 'usd')) = 605,
  'un gasto en dólares se clasifica en pesos a la tasa');

-- Pago de tarjeta con interés: el interés es gasto, el capital baja la deuda.
insert into m select 'pago', public.registrar_movimiento(jsonb_build_object(
  'espacio_id', (select e from k), 'tipo', 'pago_deuda', 'fecha', current_date,
  'cuenta_id', (select popular from k), 'cuenta_destino_id', (select visa from k), 'monto', '5000', 'interes', '450'));
select prueba.ok(prueba.saldo((select visa from k)) = -12000 + 4550, 'el capital reduce la deuda');
select prueba.ok((select c.sistema from public.movimiento_categorias x join public.categorias c on c.id = x.categoria_id
  where x.movimiento_id = (select id from m where nombre = 'pago')) = 'intereses', 'el interés va a Intereses');
select prueba.falla(format($$select public.registrar_movimiento('{"espacio_id":"%s","tipo":"pago_deuda","cuenta_id":"%s","cuenta_destino_id":"%s","monto":"10"}')$$,
  (select e from k), (select popular from k), (select efectivo from k)), 'destino_no_es_deuda', 'solo se paga a una deuda');

-- División en categorías: cuadra y no pierde centavos.
insert into m select 'div', public.registrar_movimiento(jsonb_build_object(
  'espacio_id', (select e from k), 'tipo', 'gasto', 'fecha', current_date, 'cuenta_id', (select dolares from k),
  'monto', '10.01', 'divisiones', jsonb_build_array(
    jsonb_build_object('categoria_id', (select super from k), 'monto', '3.33'),
    jsonb_build_object('categoria_id', (select colmado from k), 'monto', '6.68'))));
select prueba.ok((select sum(importe_base) from public.movimiento_categorias where movimiento_id = (select id from m where nombre = 'div'))
  = -(select importe_base from public.partidas where movimiento_id = (select id from m where nombre = 'div')),
  'la división suma exactamente lo de la partida en moneda base');
select prueba.falla(format($$select public.registrar_movimiento('{"espacio_id":"%s","tipo":"gasto","cuenta_id":"%s","monto":"10","divisiones":[{"categoria_id":"%s","monto":"4"}]}')$$,
  (select e from k), (select popular from k), (select super from k)), 'division_no_cuadra', 'una división que no cuadra no');

-- Edición: mismo id, libro reescrito.
select public.editar_movimiento((select id from m where nombre = 'super'), jsonb_build_object(
  'tipo', 'gasto', 'cuenta_id', (select efectivo from k), 'monto', '1000', 'categoria_id', (select colmado from k)));
select prueba.ok((select count(*) from public.partidas where movimiento_id = (select id from m where nombre = 'super')) = 1,
  'editar no deja partidas viejas');
select prueba.ok((select cuenta_id from public.partidas where movimiento_id = (select id from m where nombre = 'super')) = (select efectivo from k),
  'editar cambia la cuenta');

-- Papelera
select public.borrar_movimiento((select id from m where nombre = 'sincat'));
select prueba.ok(prueba.saldo((select efectivo from k)) = 2500 + 3000 - 1000, 'lo borrado no cuenta');
select public.restaurar_movimiento((select id from m where nombre = 'sincat'));
select prueba.ok(prueba.saldo((select efectivo from k)) = 2500 + 3000 - 1000 - 100, 'restaurar lo devuelve');
select prueba.falla(format($$select public.borrar_movimiento('%s')$$,
  (select m2.id from public.movimientos m2 where m2.espacio_id = (select e from k) and m2.tipo = 'apertura' limit 1)),
  'apertura_no_se_borra', 'la apertura no se borra');

-- Periodo cerrado
reset role;
insert into public.cierres (espacio_id, periodo) values ((select e from k), date_trunc('month', current_date - interval '2 months'));
select prueba.como(:'ana');
select prueba.falla(format($$select public.registrar_movimiento('{"espacio_id":"%s","tipo":"gasto","cuenta_id":"%s","monto":"10","fecha":"%s"}')$$,
  (select e from k), (select popular from k), (current_date - interval '2 months')::date), 'periodo_cerrado',
  'no se registra en un mes cerrado');
select prueba.falla($$select public.cerrar_mes((select e from k), current_date)$$, 'mes_no_terminado', 'no se cierra el mes en curso');

-- Archivar con saldo exige destino.
select prueba.falla(format($$select public.archivar_cuenta('%s')$$, (select dolares from k)), 'cuenta_con_saldo',
  'archivar con saldo pide a dónde va');
reset role;

-- Invariantes del libro.
select prueba.ok(not exists (
  select 1 from public.movimientos mv where mv.tipo = 'transferencia'
    and (select count(*) from public.partidas pa where pa.movimiento_id = mv.id) <> 2
), 'toda transferencia tiene dos partidas');
select prueba.ok(not exists (
  select 1 from public.movimientos mv where mv.tipo in ('gasto', 'ingreso') and mv.borrado_en is null
    and (select sum(importe_base) from public.movimiento_categorias x where x.movimiento_id = mv.id)
      <> (select abs(sum(importe_base)) from public.partidas pa where pa.movimiento_id = mv.id)
), 'la clasificación de cada gasto e ingreso cuadra con su partida');
select prueba.ok(not exists (
  select 1 from public.partidas pa join public.cuentas c on c.id = pa.cuenta_id where c.espacio_id <> pa.espacio_id
), 'ninguna partida apunta a una cuenta de otro espacio');
