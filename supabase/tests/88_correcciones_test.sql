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

-- ------------------------------------------------------------------ avisos y horas de silencio
\set gil '00000000-0000-0000-0000-0000000000a9'
insert into auth.users (id, email) values (:'gil', 'gil@koontar.test');
select prueba.como(:'gil');
create temp table gi as select public.completar_onboarding(jsonb_build_object(
  'pais', 'DO', 'frecuencia_cobro', 'mensual', 'usa_dolares', true, 'tasa_usd', '60',
  'cuentas', jsonb_build_array(jsonb_build_object('nombre', 'Banco', 'tipo', 'banco', 'saldo', '100000')))) as e;
create temp table gd as select (select e from gi) as e,
  (select id from public.cuentas where espacio_id = (select e from gi) and nombre = 'Banco') as banco,
  (select id from public.categorias where espacio_id = (select e from gi) and nombre = 'Ropa y cuidado personal') as ropa,
  (select id from public.categorias where espacio_id = (select e from gi) and nombre = 'Salidas') as salidas;
insert into public.presupuestos (espacio_id, categoria_id, periodo, monto)
  select e, ropa, date_trunc('month', current_date)::date, 100 from gd;
insert into public.presupuestos (espacio_id, categoria_id, periodo, monto)
  select e, salidas, date_trunc('month', current_date)::date, 1000 from gd;
select public.registrar_movimiento(jsonb_build_object('espacio_id', e, 'tipo', 'gasto', 'cuenta_id', banco, 'monto', '500', 'categoria_id', ropa)) from gd;
select public.registrar_movimiento(jsonb_build_object('espacio_id', e, 'tipo', 'gasto', 'cuenta_id', banco, 'monto', '835', 'categoria_id', salidas)) from gd;
reset role;
grant select on gd to authenticated;
update public.perfiles set hora_avisos = 8, silencio_desde = 21, silencio_hasta = 9 where usuario_id = :'gil';
create function prueba.a_las(p_hora int, p_dias int default 0) returns timestamptz language sql as $$
  select ((now() at time zone 'America/Santo_Domingo')::date + p_dias + make_interval(hours => p_hora, mins => 10))
    at time zone 'America/Santo_Domingo';
$$;
select public._trabajo_avisos(prueba.a_las(8));
select prueba.ok((select count(*) from public.avisos where espacio_id = (select e from gd)) = 0, 'a las 8 hay silencio: todavía nada');
select public._trabajo_avisos(prueba.a_las(9));
select prueba.ok((select count(*) from public.avisos where espacio_id = (select e from gd)) > 0,
  'los avisos de las 8 salen a las 9, cuando termina el silencio');
select prueba.ok((select titulo from public.avisos where espacio_id = (select e from gd) and clave like 'presupuesto_pasado:%') = 'Ropa y cuidado personal: te pasaste del presupuesto'
  and (select cuerpo from public.avisos where espacio_id = (select e from gd) and clave like 'presupuesto_pasado:%') = 'Gastaste RD$ 400.00 de más este mes: el 500 % de lo planificado.',
  'con 500 de 100 dice 500 %, no 80 %');
select prueba.ok((select titulo from public.avisos where espacio_id = (select e from gd) and clave like 'presupuesto_80:%') = 'Salidas: vas por el 83 %', 'y antes de pasarse, el porcentaje de verdad');
select prueba.como(:'gil');
select public.registrar_movimiento(jsonb_build_object('espacio_id', e, 'tipo', 'gasto', 'cuenta_id', banco, 'monto', '200', 'categoria_id', salidas, 'fecha', current_date)) from gd;
reset role;
select public.evaluar_avisos_espacio((select e from gd));
select prueba.ok((select count(*) from public.avisos where espacio_id = (select e from gd) and titulo like 'Salidas%') = 2, 'pasarse avisa aparte');
select public.evaluar_avisos_espacio((select e from gd));
select prueba.ok((select count(*) from public.avisos where espacio_id = (select e from gd) and titulo like 'Salidas%') = 2, 'una sola vez');

-- El recordatorio de las 8 de la noche, con silencio desde las 7: sale en la mañana y pregunta por ayer.
delete from public.avisos where espacio_id = (select e from gd);
update public.perfiles set silencio_desde = 19, silencio_hasta = 7 where usuario_id = :'gil';
delete from public.movimientos where espacio_id = (select e from gd) and tipo <> 'apertura' and fecha = current_date - 1;
select public._trabajo_avisos(prueba.a_las(20));
select prueba.ok((select count(*) from public.avisos where espacio_id = (select e from gd) and tipo = 'recordatorio') = 0, 'en silencio no interrumpe');
select public._trabajo_avisos(prueba.a_las(7));
select prueba.ok((select titulo from public.avisos where espacio_id = (select e from gd) and tipo = 'recordatorio') = '¿Anotaste lo de ayer?', 'y no se pierde');

-- Lo creado en silencio espera; no se marca como enviado sin salir.
update public.avisos set enviado_en = now() where enviado_en is null;
delete from public.avisos where espacio_id = (select e from gd);
insert into public.dispositivos (usuario_id, token, plataforma) values (:'gil', 'ExponentPushToken[gil]', 'android');
update public.perfiles set silencio_desde = extract(hour from now() at time zone 'America/Santo_Domingo')::int,
  silencio_hasta = (extract(hour from now() at time zone 'America/Santo_Domingo')::int + 1) % 24 where usuario_id = :'gil';
insert into public.avisos (espacio_id, tipo, titulo, cuerpo, clave, fecha) values ((select e from gd), 'recordatorio', 'x', 'y', 'z', current_date);
select prueba.ok(public.tomar_notificaciones() = '[]' and (select enviado_en is null from public.avisos where clave = 'z' and espacio_id = (select e from gd)),
  'en silencio, la notificación espera');
update public.perfiles set silencio_desde = null, silencio_hasta = null where usuario_id = :'gil';
select prueba.ok(jsonb_array_length(public.tomar_notificaciones()) = 1, 'y sale al terminar');

-- ------------------------------------------------------------------ lo que se repite
select prueba.ok(public._en_su_dia(public.sumar_periodo('2027-02-28', 'mensual', 1), 'mensual', 31::smallint) = '2027-03-31',
  'un pago del 31 vuelve al 31 después de febrero');
select prueba.como(:'gil');
insert into public.recurrentes (espacio_id, tipo, descripcion, monto, cuenta_id, frecuencia, proxima_fecha)
  select e, 'gasto', 'Alquiler', 100, banco, 'mensual', '2027-01-31' from gd;
reset role;
update public.recurrentes set proxima_fecha = '2027-02-28' where descripcion = 'Alquiler' and espacio_id = (select e from gd);
select prueba.ok((select dia from public.recurrentes where descripcion = 'Alquiler' and espacio_id = (select e from gd)) = 31, 'avanzar de mes no cambia el día');
update public.recurrentes set proxima_fecha = '2027-03-10' where descripcion = 'Alquiler' and espacio_id = (select e from gd);
select prueba.ok((select dia from public.recurrentes where descripcion = 'Alquiler' and espacio_id = (select e from gd)) = 10, 'pero la persona sí puede cambiarlo');

-- Un pase programado de pesos a dólares se crea, y confirmarlo por otro monto también funciona.
select prueba.como(:'gil');
select public.crear_cuenta(jsonb_build_object('espacio_id', e, 'nombre', 'Dólares', 'tipo', 'ahorro', 'moneda', 'USD')) from gd;
insert into public.recurrentes (espacio_id, tipo, descripcion, monto, cuenta_id, cuenta_destino_id, frecuencia, proxima_fecha)
  select e, 'transferencia', 'Ahorro en dólares', 6000, banco,
    (select id from public.cuentas where espacio_id = gd.e and nombre = 'Dólares'), 'mensual', current_date from gd;
reset role;
select public.trabajo_recurrentes();
create temp table pase as select id from public.movimientos where espacio_id = (select e from gd) and descripcion = 'Ahorro en dólares';
grant select on pase to authenticated;
select prueba.ok((select max(importe) from public.partidas where movimiento_id = (select id from pase)) = 100, 'RD$6,000 llegan como US$100');
select prueba.como(:'gil');
select public.confirmar_movimiento((select id from pase), jsonb_build_object('monto', '9000'));
select prueba.ok((select max(importe) from public.partidas where movimiento_id = (select id from pase)) = 150, 'al confirmar por 9,000 llegan 150');

-- ------------------------------------------------------------------ SAN y metas
create temp table sg as select public.crear_san(jsonb_build_object('espacio_id', e, 'nombre', 'Oficina', 'cuota', '1000',
  'frecuencia', 'mensual', 'fecha_inicio', current_date, 'participantes', 5, 'mi_turno', 2)) as id from gd;
select public.pagar_cuota_san((select id from sg), 1::smallint, (select banco from gd)) as cuota \gset
select public.borrar_movimiento(:'cuota');
select prueba.ok(not exists (select 1 from public.san_pagos where san_id = (select id from sg)), 'borrar la cuota la desmarca en el SAN');
select public.restaurar_movimiento(:'cuota');
select prueba.ok(exists (select 1 from public.san_pagos where san_id = (select id from sg) and movimiento_id = :'cuota'), 'y restaurarla la vuelve a marcar');
select public.anular_cuota_san((select id from sg), 1::smallint);
select public.pagar_cuota_san((select id from sg), 1::smallint, (select banco from gd));
select prueba.falla(format('select public.restaurar_movimiento(%L)', :'cuota'), 'cuota_ya_pagada', 'la vieja no se cuenta dos veces');
select public.recibir_san((select id from sg), (select banco from gd)) as recibido \gset
select public.borrar_movimiento(:'recibido');
select prueba.ok((select recibido_en is null from public.sanes where id = (select id from sg)), 'borrar lo recibido lo desmarca');
select public.restaurar_movimiento(:'recibido');
select prueba.ok((select recibido_en is not null from public.sanes where id = (select id from sg)), 'y restaurarlo lo marca');

insert into public.metas (espacio_id, nombre, objetivo) select e, 'Viaje', 900000 from gd;
select saldo::text as todo from public.saldos((select e from gd)) where cuenta_id = (select banco from gd) \gset
select public.mover_meta((select id from public.metas where espacio_id = (select e from gd)), :'todo', '00000000-0000-0000-0000-00000000ab01');
select public.mover_meta((select id from public.metas where espacio_id = (select e from gd)), :'todo', '00000000-0000-0000-0000-00000000ab01');
select prueba.ok(public.apartado_meta((select id from public.metas where espacio_id = (select e from gd))) = :'todo'::numeric, 'reintentar un aporte ni falla ni lo repite');
reset role;

-- ------------------------------------------------------------------ un mes cerrado no cambia
select prueba.como(:'gil');
select public.registrar_movimiento(jsonb_build_object('espacio_id', e, 'tipo', 'gasto', 'cuenta_id', banco, 'monto', '70',
  'fecha', (date_trunc('month', current_date) - interval '20 days')::date)) as viejo from gd \gset
reset role;
update public.movimientos set estado = 'por_confirmar' where id = :'viejo';
select prueba.como(:'gil');
select prueba.ok((public.resumen_periodo(e, date_trunc('month', current_date)::date, current_date) ->> 'por_confirmar')::int
  = (select count(*) from public.movimientos m where m.espacio_id = gd.e and m.estado = 'por_confirmar' and m.borrado_en is null
     and m.fecha between date_trunc('month', current_date)::date and current_date), 'lo pendiente de otro mes no sale en este') from gd;
select public.cerrar_mes((select e from gd), (select date_trunc('month', fecha)::date from public.movimientos where id = :'viejo'));
select prueba.falla(format('select public.confirmar_movimiento(%L)', :'viejo'), 'periodo_cerrado', 'confirmar no cambia un mes cerrado');
select public.reabrir_mes((select e from gd), (select date_trunc('month', fecha)::date from public.movimientos where id = :'viejo'));
select public.confirmar_movimiento(:'viejo');
select prueba.ok((select estado from public.movimientos where id = :'viejo') = 'confirmado', 'al reabrirlo sí se confirma');
reset role;

-- ------------------------------------------------------------------ archivar no deja pagos rotos
select prueba.como(:'gil');
create temp table ar as select e, public.crear_cuenta(jsonb_build_object('espacio_id', e, 'nombre', 'Vieja', 'tipo', 'banco', 'moneda', 'DOP', 'saldo', '500')) as vieja,
  public.crear_cuenta(jsonb_build_object('espacio_id', e, 'nombre', 'Otra', 'tipo', 'banco', 'moneda', 'DOP')) as otra, banco from gd;
insert into public.categorias (espacio_id, nombre, tipo, icono, grupo) select e, 'Gimnasio viejo', 'gasto', 'tag', 'flexible' from ar;
insert into public.recurrentes (espacio_id, tipo, descripcion, monto, frecuencia, proxima_fecha, cuenta_id, categoria_id)
  select e, 'gasto', 'Se muda', 10, 'mensual', (now() at time zone 'America/Santo_Domingo')::date, vieja, (select id from public.categorias where espacio_id = ar.e and nombre = 'Gimnasio viejo') from ar;
insert into public.recurrentes (espacio_id, tipo, descripcion, monto, frecuencia, proxima_fecha, cuenta_id)
  select e, 'gasto', 'Se apaga', 10, 'mensual', (now() at time zone 'America/Santo_Domingo')::date, otra from ar;
update public.categorias set archivada_en = now() where nombre = 'Gimnasio viejo';
select public.archivar_cuenta(vieja, banco) from ar;
select public.archivar_cuenta(otra) from ar;
select prueba.ok((select cuenta_id = banco and activo from public.recurrentes, ar where descripcion = 'Se muda'), 'el pago programado se va con el saldo');
select prueba.ok((select not activo from public.recurrentes where descripcion = 'Se apaga'), 'sin cuenta que lo reciba, se apaga');
reset role;
select public.trabajo_recurrentes();
select prueba.ok((select errores from public.ejecuciones where trabajo = 'recurrentes' order by id desc limit 1) = 0, 'nada falla en silencio');
select prueba.ok(exists (select 1 from public.movimientos where descripcion = 'Se muda'), 'y entra aunque su categoría ya no exista');

-- ------------------------------------------------------------------ una devolución no paga el corte
select prueba.como(:'gil');
create temp table tj as select e, public.crear_cuenta(jsonb_build_object('espacio_id', e, 'nombre', 'Master', 'tipo', 'tarjeta', 'moneda', 'DOP',
  'saldo', '10000', 'fecha_saldo', ((now() at time zone 'America/Santo_Domingo')::date - 40)::text, 'dia_corte', extract(day from (now() at time zone 'America/Santo_Domingo')::date - 2)::int, 'dia_pago', extract(day from (now() at time zone 'America/Santo_Domingo')::date + 15)::int)) as id, banco from gd;
select public.registrar_movimiento(jsonb_build_object('espacio_id', e, 'tipo', 'ingreso', 'devolucion', true, 'cuenta_id', id, 'monto', '2000')) from tj;
select prueba.ok((public.estado_tarjeta(id) ->> 'pago_sin_intereses')::numeric = 10000 and (public.estado_tarjeta(id) ->> 'deuda')::numeric = 8000,
  'la devolución baja la deuda, no lo que toca pagar') from tj;
select public.registrar_movimiento(jsonb_build_object('espacio_id', e, 'tipo', 'pago_deuda', 'cuenta_id', banco, 'cuenta_destino_id', id, 'monto', '4000')) from tj;
select prueba.ok((public.estado_tarjeta(id) ->> 'pago_sin_intereses')::numeric = 6000, 'el pago sí') from tj;
reset role;

-- ------------------------------------------------------------------ descargar todo
insert into public.san_participantes (espacio_id, san_id, turno, nombre) select gd.e, sg.id, 1, 'Ana' from gd, sg;
select prueba.como(:'gil');
insert into public.etiquetas (espacio_id, nombre) select e, 'navidad' from gd;
select public.registrar_movimiento(jsonb_build_object('espacio_id', e, 'tipo', 'gasto', 'cuenta_id', banco, 'monto', '15',
  'etiquetas', jsonb_build_array((select id from public.etiquetas where espacio_id = gd.e)))) from gd;
create temp table ex as select public.exportar_datos() as d;
select prueba.ok(jsonb_array_length(x -> 'san_participantes') = 1 and jsonb_array_length(x -> 'san_pagos') = 1
  and jsonb_array_length(x -> 'favoritos') > 0 and jsonb_typeof(x -> 'planes') = 'array'
  and exists (select 1 from jsonb_array_elements(x -> 'movimientos') m where jsonb_array_length(nullif(m -> 'etiquetas', 'null')) = 1),
  'lo que faltaba al descargar ya sale') from (select d -> 'espacios' -> 0 as x from ex) q;
select prueba.ok(position('ExponentPushToken' in d::text) = 0, 'sin las llaves de los equipos') from ex;
reset role;
-- Toda tabla con datos de la persona tiene su sitio en la descarga, con otro nombre o con el suyo.
create temp table donde (tabla text primary key, clave text);
insert into donde values ('aceptaciones_legales', 'aceptaciones'), ('perfiles', 'perfil'), ('meta_aportes', 'aportes'),
  ('espacio_miembros', 'miembros'), ('bitacora', 'actividad'), ('buzones', 'buzon'),
  ('partidas', 'movimientos'), ('movimiento_categorias', 'movimientos'), ('movimiento_etiquetas', 'movimientos');
select prueba.ok(count(*) = 0, 'ninguna tabla se queda fuera de la descarga: ' || coalesce(string_agg(tabla, ', '), ''))
from (
  select distinct c.table_name as tabla from information_schema.columns c
  join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
  where c.table_schema = 'public' and c.column_name in ('espacio_id', 'usuario_id')
) x left join donde using (tabla), ex
where not (ex.d ? coalesce(donde.clave, x.tabla)) and not (ex.d -> 'espacios' -> 0 ? coalesce(donde.clave, x.tabla));
