-- Correcciones de la 2.5.1: cada bloque reproduce un fallo que tuvo la app.
\set dora '00000000-0000-0000-0000-0000000000d0'

-- ------------------------------------------------------- impuestos y topes por año
select prueba.ok((select valor -> 4 ->> 'tasa' from public.parametros_fiscales
  where pais = 'DO' and anio = 2027 and clave = 'isr_escala') = '27', 'la escala del ISR de 2027 está, con su tramo del 27 %');
select prueba.ok((select valor -> 0 ->> 'hasta' from public.parametros_fiscales
  where pais = 'DO' and anio = 2026 and clave = 'isr_escala') = '416220.00', 'y la de 2026 no cambió');
select prueba.ok((select bool_and(abs((s.t ->> 'fijo')::numeric
    + ((s.t ->> 'hasta')::numeric - (s.t ->> 'desde')::numeric + 0.01) * (s.t ->> 'tasa')::numeric / 100
    - (s.sig ->> 'fijo')::numeric) < 0.01)
  from (select t, lead(t) over (order by n) as sig from public.parametros_fiscales,
    jsonb_array_elements(valor) with ordinality x(t, n)
    where pais = 'DO' and anio = 2027 and clave = 'isr_escala') s where s.sig is not null),
  'el monto fijo de cada tramo es lo acumulado de los anteriores');
select prueba.ok((select count(*) from public.parametros_fiscales
  where pais = 'DO' and anio in (2026, 2027) and clave in ('afp_tope_mensual', 'sfs_tope_mensual')) = 4,
  'los topes de la TSS se guardan por año');

-- ------------------------------------------------------- el saldo de hoy y lo programado
insert into auth.users (id, email) values (:'dora', 'dora@koontar.test');
select prueba.como(:'dora');
create temp table d as select public.completar_onboarding(jsonb_build_object(
  'pais', 'DO', 'frecuencia_cobro', 'irregular', 'usa_dolares', true, 'tasa_usd', '60',
  'cuentas', jsonb_build_array(
    jsonb_build_object('nombre', 'Banco', 'tipo', 'banco', 'saldo', '100000'),
    jsonb_build_object('nombre', 'Visa', 'tipo', 'tarjeta', 'saldo', '0', 'limite_credito', '50000',
      'dia_corte', extract(day from current_date - 5)::int, 'dia_pago', extract(day from current_date + 5)::int)
  ))) as e;
reset role;
create temp table dd as select e, prueba.cuenta(e, 'Banco') as banco, prueba.cuenta(e, 'Visa') as visa,
  prueba.categoria(e, 'Luz') as luz from d;
grant select on dd to authenticated;
select prueba.como(:'dora');

create temp table futuro as select public.registrar_movimiento(jsonb_build_object('espacio_id', (select e from dd),
  'tipo', 'gasto', 'fecha', current_date + 10, 'cuenta_id', (select banco from dd), 'monto', '30000',
  'categoria_id', (select luz from dd), 'descripcion', 'Seguro del carro')) as id;
select prueba.ok((select saldo from public.saldos((select e from dd)) where cuenta_id = (select banco from dd)) = 100000,
  'un gasto con fecha futura no baja el saldo de hoy');
select prueba.ok((select programado from public.saldos((select e from dd)) where cuenta_id = (select banco from dd)) = -30000,
  'pero se ve aparte, como programado');
select prueba.ok((public.inicio((select e from dd)) ->> 'saldo_disponible')::numeric = 100000,
  'Inicio parte de lo que hay hoy');
select prueba.ok((public.inicio((select e from dd)) ->> 'comprometido')::numeric = 30000,
  'y lo programado antes del cobro queda comprometido');
select prueba.ok((public.inicio((select e from dd)) ->> 'disponible')::numeric = 70000,
  'así lo que puede gastar ya lo descuenta, una sola vez');
select prueba.ok(exists (select 1 from public.eventos((select e from dd), current_date, current_date + 15)
  where tipo = 'programado' and monto = -30000 and titulo = 'Seguro del carro'), 'lo programado sale entre lo que viene');
select prueba.ok((public.indicadores((select e from dd)) ->> 'liquido')::numeric = 100000, 'la salud usa el saldo de hoy');
select prueba.ok((select (x ->> 'gastos')::numeric from jsonb_array_elements(public.serie_mensual((select e from dd), 1)) x) = 0,
  'el mes en curso no suma lo que aún no pasa');
select public.registrar_movimiento(jsonb_build_object('espacio_id', (select e from dd),
  'tipo', 'ingreso', 'fecha', current_date + 3, 'cuenta_id', (select banco from dd), 'monto', '9000'));
select prueba.ok((public.inicio((select e from dd)) ->> 'disponible')::numeric = 70000,
  'un ingreso que no ha llegado no se puede gastar todavía');

-- Lo que está por confirmar ya pasó o vence: también espera su dinero.
insert into public.recurrentes (espacio_id, tipo, descripcion, monto, cuenta_id, categoria_id, frecuencia, proxima_fecha)
values ((select e from dd), 'gasto', 'Alquiler', 15000, (select banco from dd), (select luz from dd), 'anual', current_date);
select prueba.ok((public.inicio((select e from dd)) ->> 'disponible')::numeric = 55000, 'el pago fijo de hoy está comprometido');
reset role;
select public.trabajo_recurrentes();
select prueba.como(:'dora');
select prueba.ok((public.inicio((select e from dd)) ->> 'disponible')::numeric = 55000,
  'y lo sigue estando mientras espera que lo confirmen');

-- Un pago de tarjeta con fecha futura no la da por pagada hoy, ni se descuenta dos veces.
select public.registrar_movimiento(jsonb_build_object('espacio_id', (select e from dd), 'tipo', 'gasto',
  'fecha', current_date - 8, 'cuenta_id', (select visa from dd), 'monto', '10000', 'categoria_id', (select luz from dd)));
select prueba.ok((public.inicio((select e from dd)) ->> 'comprometido')::numeric = 55000, 'el corte de la tarjeta se compromete');
select public.registrar_movimiento(jsonb_build_object('espacio_id', (select e from dd), 'tipo', 'pago_deuda',
  'fecha', current_date + 4, 'cuenta_id', (select banco from dd), 'cuenta_destino_id', (select visa from dd), 'monto', '10000'));
select prueba.ok((public.estado_tarjeta((select visa from dd)) ->> 'deuda')::numeric = 10000,
  'la tarjeta se sigue debiendo hasta el día del pago');
select prueba.ok((public.inicio((select e from dd)) ->> 'comprometido')::numeric = 55000,
  'y programar su pago no lo cuenta dos veces');

-- La cuota de un préstamo pagada unos días antes ya no está comprometida.
select public.crear_cuenta(jsonb_build_object('espacio_id', (select e from dd), 'nombre', 'Carro', 'tipo', 'prestamo',
  'saldo', '200000', 'cuota', '8000', 'fecha_inicio', (current_date + 6 - interval '1 month')::date));
select prueba.ok((public.inicio((select e from dd)) ->> 'comprometido')::numeric >= 63000, 'la cuota del préstamo se compromete');
reset role;
create temp table carro as select prueba.cuenta((select e from dd), 'Carro') as id;
grant select on carro to authenticated;
select prueba.como(:'dora');
select public.registrar_movimiento(jsonb_build_object('espacio_id', (select e from dd), 'tipo', 'pago_deuda',
  'fecha', current_date, 'cuenta_id', (select banco from dd), 'cuenta_destino_id', (select id from carro),
  'monto', '8000', 'interes', '2500'));
select prueba.ok(not exists (select 1 from public.eventos((select e from dd), current_date, current_date + 10) where tipo = 'cuota_prestamo'),
  'y al pagarla unos días antes deja de esperarla');

-- ------------------------------------------------------- salud: monedas, mínimos y fondo
reset role;
\set eva '00000000-0000-0000-0000-0000000000e0'
insert into auth.users (id, email) values (:'eva', 'eva@koontar.test');
select prueba.como(:'eva');
create temp table ev as select public.completar_onboarding(jsonb_build_object(
  'pais', 'DO', 'frecuencia_cobro', 'mensual', 'usa_dolares', true, 'tasa_usd', '60',
  'cuentas', jsonb_build_array(jsonb_build_object('nombre', 'Banco', 'tipo', 'banco', 'saldo', '100000')))) as e;
select public.crear_cuenta(jsonb_build_object('espacio_id', (select e from ev), 'nombre', 'Visa US', 'tipo', 'tarjeta',
  'moneda', 'USD', 'saldo', '500', 'limite_credito', '2000'));
select prueba.ok((public.indicadores((select e from ev)) ->> 'credito_limite')::numeric = 120000,
  'el límite en dólares se convierte a pesos');
select prueba.ok((public.indicadores((select e from ev)) ->> 'credito_usado')::numeric = 30000, 'igual que lo usado: 25 %, no 1500 %');
select public.crear_cuenta(jsonb_build_object('espacio_id', (select e from ev), 'nombre', 'Préstamo US', 'tipo', 'prestamo',
  'moneda', 'USD', 'saldo', '5000', 'cuota', '300'));
select prueba.ok((public.indicadores((select e from ev)) ->> 'cuotas_mensuales')::numeric = 18000 + 1500,
  'una cuota de US$300 cuenta como RD$18,000, más el mínimo de la tarjeta');
select public.crear_cuenta(jsonb_build_object('espacio_id', (select e from ev), 'nombre', 'Gold', 'tipo', 'tarjeta',
  'saldo', '300000'));
select prueba.ok((public.indicadores((select e from ev)) ->> 'pagos_minimos')::numeric = 16500,
  'deber 300,000 en una tarjeta trae su pago mínimo');
select prueba.ok((public.indicadores((select e from ev)) ->> 'credito_usado')::numeric = 30000,
  'una tarjeta sin límite puesto no infla el uso de las demás');
select public.crear_cuenta(jsonb_build_object('espacio_id', (select e from ev), 'nombre', 'Saldado', 'tipo', 'prestamo', 'cuota', '9000'));
select prueba.ok((public.indicadores((select e from ev)) ->> 'cuotas_mensuales')::numeric = 18000 + 16500,
  'un préstamo ya pagado no trae cuota');
select public.crear_cuenta(jsonb_build_object('espacio_id', (select e from ev), 'nombre', 'San Cristóbal', 'tipo', 'prestamo',
  'saldo', '10000', 'informal', true, 'redito_pct', '10'));
select prueba.ok((public.indicadores((select e from ev)) ->> 'cuotas_mensuales')::numeric = 18000 + 16500 + 1000,
  'en un préstamo a rédito, lo del mes es el rédito');
insert into public.metas (espacio_id, nombre, objetivo, tipo) values ((select e from ev), 'Fondo', 200000, 'emergencia');
select public.mover_meta((select id from public.metas where espacio_id = (select e from ev)), '90000');
select prueba.ok((public.indicadores((select e from ev)) ->> 'liquido')::numeric = 100000
  and (public.indicadores((select e from ev)) ->> 'emergencia_fuera')::numeric = 0,
  'lo apartado dentro del banco no es dinero aparte');
select public.registrar_movimiento(jsonb_build_object('espacio_id', (select e from ev), 'tipo', 'gasto',
  'fecha', current_date + 40, 'cuenta_id', (select id from public.cuentas where espacio_id = (select e from ev) and nombre = 'Banco'), 'monto', '10'));
select prueba.ok((public.indicadores((select e from ev)) ->> 'meses_con_datos')::int = 0, 'un mes futuro no es un mes con datos');
reset role;

-- ------------------------------------------------------------------ devoluciones y le debo
\set fela '00000000-0000-0000-0000-0000000000f0'
insert into auth.users (id, email) values (:'fela', 'fela@koontar.test');
select prueba.como(:'fela');
create temp table fe as select public.completar_onboarding(jsonb_build_object(
  'pais', 'DO', 'frecuencia_cobro', 'mensual', 'usa_dolares', false,
  'cuentas', jsonb_build_array(jsonb_build_object('nombre', 'Banco', 'tipo', 'banco', 'saldo', '10000')))) as e;
create temp table fd as select (select e from fe) as e,
  (select id from public.cuentas where espacio_id = (select e from fe) and nombre = 'Banco') as banco,
  (select id from public.categorias where espacio_id = (select e from fe) and nombre = 'Ropa y cuidado personal') as ropa,
  (select id from public.categorias where espacio_id = (select e from fe) and nombre = 'Sueldo') as sueldo;
select public.guardar_viaje(jsonb_build_object('espacio_id', (select e from fd), 'nombre', 'Samaná', 'moneda', 'DOP',
  'presupuesto', '5000', 'desde', current_date, 'hasta', current_date + 3)) as viaje \gset
select public.registrar_movimiento(jsonb_build_object('espacio_id', (select e from fd), 'tipo', 'gasto', 'cuenta_id', (select banco from fd),
  'monto', '3000', 'categoria_id', (select ropa from fd), 'viaje_id', :'viaje'));
select public.registrar_movimiento(jsonb_build_object('espacio_id', (select e from fd), 'tipo', 'ingreso', 'devolucion', true,
  'cuenta_id', (select banco from fd), 'monto', '1200', 'categoria_id', (select ropa from fd), 'viaje_id', :'viaje')) as devuelta \gset
select prueba.ok((r ->> 'gastos')::numeric = 1800 and (r ->> 'ingresos')::numeric = 0,
  'lo devuelto baja lo gastado y no es un ingreso')
  from public.resumen_periodo((select e from fd), current_date, current_date) r;
select prueba.ok((select (l ->> 'gastado')::numeric from jsonb_array_elements(public.presupuesto_mes((select e from fd), current_date) -> 'lineas') l
  where l ->> 'categoria_id' = (select ropa::text from fd)) = 1800, 'también en el presupuesto');
select prueba.ok((v ->> 'gastado')::numeric = 1800 and (v ->> 'gastos')::int = 1, 'y en el viaje')
  from jsonb_array_elements(public.resumen_viajes((select e from fd), :'viaje')) v;
select prueba.ok((public.buscar_movimientos((select e from fd)) -> 'dias' -> current_date::text ->> 'gastos')::numeric = 1800, 'y en el total del día');
select prueba.ok((select saldo from public.saldos((select e from fd)) where cuenta_id = (select banco from fd)) = 8200, 'el dinero sí entra a la cuenta');
select public.editar_movimiento(:'devuelta', jsonb_build_object('cuenta_id', (select banco from fd), 'monto', '1000', 'categoria_id', (select ropa from fd)));
select prueba.ok((public.resumen_periodo((select e from fd), current_date, current_date) ->> 'gastos')::numeric = 2000,
  'editarla desde una versión anterior no la vuelve ingreso');
select prueba.falla(format($q$select public.registrar_movimiento(jsonb_build_object('espacio_id', %L, 'tipo', 'ingreso', 'devolucion', true,
  'cuenta_id', %L, 'monto', '1', 'categoria_id', %L))$q$, (select e from fd), (select banco from fd), (select sueldo from fd)),
  'categoria_invalida', 'una devolución no va en una categoría de ingreso');

-- Las etiquetas no se pierden al editar otra cosa.
insert into public.etiquetas (espacio_id, nombre) values ((select e from fd), 'fiesta');
select public.registrar_movimiento(jsonb_build_object('espacio_id', (select e from fd), 'tipo', 'gasto', 'cuenta_id', (select banco from fd),
  'monto', '10', 'etiquetas', jsonb_build_array((select id from public.etiquetas where espacio_id = (select e from fd))))) as conetiqueta \gset
select public.editar_movimiento(:'conetiqueta', jsonb_build_object('cuenta_id', (select banco from fd), 'monto', '20'));
select prueba.ok((select count(*) from public.movimiento_etiquetas where movimiento_id = :'conetiqueta') = 1, 'editar sin hablar de etiquetas las conserva');

-- Me prestaron: entra a la cuenta y se debe. Le debo sin que entre nada: solo se debe.
select public.anotar_le_debo(jsonb_build_object('espacio_id', (select e from fd), 'solicitud_id', '00000000-0000-0000-0000-00000000fe01',
  'persona', 'Juan', 'monto', '1000', 'cuenta_id', (select banco from fd)));
select public.anotar_le_debo(jsonb_build_object('espacio_id', (select e from fd), 'solicitud_id', '00000000-0000-0000-0000-00000000fe01',
  'persona', 'Juan', 'monto', '1000', 'cuenta_id', (select banco from fd)));
select public.anotar_le_debo(jsonb_build_object('espacio_id', (select e from fd), 'persona', 'juan', 'monto', '500'));
select prueba.ok((select saldo from public.saldos((select e from fd)) s join public.cuentas c on c.id = s.cuenta_id where c.nombre = 'Juan') = -1500,
  'lo que me prestaron se debe, a una sola persona y una sola vez');
select prueba.ok((public.resumen_periodo((select e from fd), current_date, current_date) ->> 'ingresos')::numeric = 0, 'y no es un ingreso');
select prueba.falla(format($q$select public.anotar_le_debo(jsonb_build_object('espacio_id', %L, 'persona', ' ', 'monto', '1'))$q$, (select e from fd)),
  'persona_requerida', 'le debo pide a quién');
reset role;
