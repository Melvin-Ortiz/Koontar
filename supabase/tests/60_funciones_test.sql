-- Corte real de la tarjeta, facturas, números aprendidos, tasa del día y correos del banco.
\set ana '00000000-0000-0000-0000-00000000000a'
\set beto '00000000-0000-0000-0000-00000000000b'
delete from public.cierres;
create temp table kf as select
  prueba.espacio(:'ana') as e, prueba.espacio(:'beto') as eb,
  prueba.cuenta(prueba.espacio(:'ana'), 'Popular') as popular,
  prueba.cuenta(prueba.espacio(:'ana'), 'Visa') as visa,
  prueba.categoria(prueba.espacio(:'ana'), 'Supermercado') as super,
  public.hoy_espacio(prueba.espacio(:'ana')) as hoy;
grant select on kf to authenticated, anon;
-- El último corte de la Visa (día 20) según su configuración.
create temp table corte as select case when public._dia_del_mes(hoy, 20) > hoy
  then public._dia_del_mes((hoy - interval '1 month')::date, 20) else public._dia_del_mes(hoy, 20) end as f from kf;
grant select on corte to authenticated;

-- ---------------------------------------------------------------- tarjeta
select prueba.como(:'ana');
select prueba.ok(not (public.estado_tarjeta((select visa from kf)) ->> 'del_banco')::boolean, 'sin estado del banco, las cifras son de Koontar');
select public.guardar_corte(jsonb_build_object('cuenta_id', (select visa from kf), 'corte', (select f - 1 from corte),
  'fecha_limite', (select f + 24 from corte), 'deuda', '8000', 'pago_minimo', '400', 'limite', '60000'));
create temp table t1 as select public.estado_tarjeta((select visa from kf)) as t;
select prueba.ok((select (t ->> 'del_banco')::boolean from t1), 'con el estado del banco, manda el banco');
select prueba.ok((select t ->> 'deuda_al_corte' from t1) = '8000.00' and (select (t ->> 'ultimo_corte')::date from t1) = (select f - 1 from corte)
  and (select (t ->> 'fecha_limite')::date from t1) = (select f + 24 from corte), 'corte, deuda y fecha límite son los del banco');
select prueba.ok((select (t ->> 'proximo_corte')::date from t1) between (select f + 27 from corte) and (select f + 32 from corte), 'el próximo corte es el mes que viene');
select prueba.ok((select limite_credito from public.cuentas where id = (select visa from kf)) = 60000, 'el límite nuevo del banco se actualiza');
select prueba.ok((select dia_corte from public.cuentas where id = (select visa from kf)) = 20, 'el día de corte que puso la persona se queda');
select public.registrar_movimiento(jsonb_build_object('espacio_id', (select e from kf), 'solicitud_id', gen_random_uuid(), 'tipo', 'pago_deuda',
  'fecha', (select hoy from kf), 'monto', '300', 'cuenta_id', (select popular from kf), 'cuenta_destino_id', (select visa from kf)))
  from corte where f < (select hoy from kf) or true;
create temp table t2 as select public.estado_tarjeta((select visa from kf)) as t, public.estado_tarjeta((select visa from kf)) ->> 'pago_sin_intereses' as p;
select prueba.ok((select p::numeric from t2) <= 7700, 'lo pagado después del corte baja lo que falta');
select prueba.ok((select (t ->> 'pago_minimo')::numeric from t2) <= 100, 'y baja también el mínimo');
select public.guardar_corte(jsonb_build_object('cuenta_id', (select visa from kf), 'corte', '2020-01-20', 'limite', '10', 'fecha_limite', '2021-01-01'));
select prueba.ok((select limite_credito from public.cuentas where id = (select visa from kf)) = 60000, 'un estado viejo no cambia el límite de hoy');
select prueba.ok((select fecha_limite from public.cortes_tarjeta where corte = '2020-01-20') is null, 'una fecha límite imposible se deja fuera');
select prueba.falla(format('select public.guardar_corte(%L)', jsonb_build_object('cuenta_id', (select popular from kf), 'corte', '2026-01-01')), 'cuenta_invalida', 'solo tarjetas');

-- ---------------------------------------------------------------- facturas y números
create temp table f1 as select public.anotar_movimiento(jsonb_build_object('espacio_id', (select e from kf),
  'solicitud_id', '00000000-0000-4000-8000-0000000fac01', 'tipo', 'gasto', 'fecha', (select hoy from kf), 'monto', '1180',
  'cuenta_id', (select popular from kf), 'categoria_id', (select super from kf), 'descripcion', 'Tienda',
  'factura', '{"rnc":"101000001","ncf":"e320000000123","itbis":"180","total":"1180","comercio":"Tienda Demo","electronica":true}'::jsonb,
  'numero', jsonb_build_object('ultimos4', '9012', 'institucion_id', 'do-bhd', 'cuenta_id', (select popular from kf)))) as id;
select prueba.ok((select ncf from public.facturas where movimiento_id = (select id from f1)) = 'E320000000123', 'la factura queda con su gasto');
select prueba.ok((select cuenta_id from public.numeros_cuenta where ultimos4 = '9012') = (select popular from kf), 'aprende de qué cuenta es el número');
select prueba.ok(public.anotar_movimiento(jsonb_build_object('espacio_id', (select e from kf),
  'solicitud_id', '00000000-0000-4000-8000-0000000fac01', 'tipo', 'gasto', 'fecha', (select hoy from kf), 'monto', '1180',
  'cuenta_id', (select popular from kf), 'factura', '{"rnc":"101000001","ncf":"E320000000123"}'::jsonb)) = (select id from f1), 'mandarlo dos veces no duplica');
create temp table otra as select jsonb_build_object('espacio_id', (select e from kf),
  'solicitud_id', '00000000-0000-4000-8000-0000000fac02', 'tipo', 'gasto', 'fecha', (select hoy from kf), 'monto', '1180',
  'cuenta_id', (select popular from kf), 'factura', '{"rnc":"101000001","ncf":"E320000000123"}'::jsonb) as p;
select prueba.falla(format('select public.anotar_movimiento(%L)', (select p from otra)), 'factura_repetida', 'la misma factura en otro gasto se avisa');
select prueba.ok(public.anotar_movimiento((select p || '{"repetir":true}' from otra)) is not null, 'y se puede guardar si la persona insiste');
select prueba.falla(format('select public.anotar_movimiento(%L)', (select p || jsonb_build_object('solicitud_id', gen_random_uuid(), 'factura', null,
  'numero', jsonb_build_object('ultimos4', '1111', 'cuenta_id', (select prueba.cuenta(eb, 'Billetera') from kf))) from otra)), '', 'no se aprende una cuenta ajena');

-- ---------------------------------------------------------------- cobros ignorados
insert into public.cobros_ignorados (espacio_id, clave) select e, 'netflix|DOP' from kf;
select prueba.falla(format('insert into public.cobros_ignorados (espacio_id, clave) values (%L, %L)', (select eb from kf), 'x|DOP'), 'row-level security', 'no en el espacio de otro');

-- ---------------------------------------------------------------- tasa del día
select prueba.ok(not public.poner_tasa_del_dia((select e from kf), 'USD', '61.25'), 'la que puso hoy al empezar se respeta');
reset role;
delete from public.tasas_cambio where espacio_id = (select e from kf) and fecha >= (select hoy from kf);
insert into public.tasas_cambio (espacio_id, moneda, fecha, tasa) select e, 'USD', hoy - 1, 60.5 from kf
on conflict (espacio_id, moneda, fecha) do update set tasa = 60.5;
select prueba.como(:'ana');
select prueba.ok(public.poner_tasa_del_dia((select e from kf), 'USD', '61.25'), 'al otro día, pone la tasa del día');
select prueba.ok((select tasa from public.tasas_cambio where espacio_id = (select e from kf) and moneda = 'USD' order by fecha desc limit 1) = 61.25, 'y queda vigente');
select prueba.ok(not public.poner_tasa_del_dia((select e from kf), 'USD', '6125'), 'un salto imposible no entra');
select prueba.ok(not public.poner_tasa_del_dia((select e from kf), 'EUR', '70'), 'ni una moneda que no usa');
select public.fijar_tasa((select e from kf), 'USD', '62');
select prueba.ok(not public.poner_tasa_del_dia((select e from kf), 'USD', '61.30')
  and (select tasa from public.tasas_cambio where espacio_id = (select e from kf) and moneda = 'USD' order by fecha desc limit 1) = 62, 'la puesta a mano hoy manda');
update public.espacios set tasa_automatica = false where id = (select e from kf);
delete from public.cobros_ignorados;
select prueba.ok(not public.poner_tasa_del_dia((select e from kf), 'USD', '61.40'), 'apagada, no cambia nada');
select prueba.falla(format('select public.poner_tasa_del_dia(%L, %L, %L)', (select eb from kf), 'USD', '61'), 'sin_acceso', 'ni en el espacio de otro');

-- ---------------------------------------------------------------- correos
create temp table bz as select public.abrir_buzon((select e from kf)) as t;
select prueba.ok((select t from bz) ~ '^[a-z2-9]{20}$' and public.abrir_buzon((select e from kf)) = (select t from bz), 'la dirección es larga y no cambia sola');
select prueba.falla(format('select public.abrir_buzon(%L)', (select eb from kf)), 'sin_acceso', 'nadie abre el buzón de otro');
select prueba.falla(format('select public.recibir_correo(%L, %L, %L, %L)', (select t from bz), 'a', 'b', 'c'), 'permission denied', 'la app no recibe correos');
reset role;
select prueba.ok(public.recibir_correo((select t from bz), 'Banco <avisos@banco.test>', 'Consumo', 'Consumo de RD$450.00 en TIENDA') = 'guardado', 'llega un aviso');
select prueba.ok(public.recibir_correo((select t from bz), 'Banco <avisos@banco.test>', 'Consumo', 'Consumo de RD$450.00 en TIENDA') = 'repetido', 'el mismo no entra dos veces');
select prueba.ok(public.recibir_correo((select t from bz), 'avisos@banco.test', 'Código de validación de compra', '123456') = 'codigo', 'un código de seguridad no se guarda');
select prueba.ok(public.recibir_correo((select t from bz), 'avisos@banco.test', 'Aviso', 'Tu código temporal es 123456') = 'codigo', 'ni en el cuerpo');
select prueba.ok(public.recibir_correo((select t from bz), 'forwarding-noreply@google.com', '(#482913375) Gmail Forwarding Confirmation', 'code') = 'reenvio', 'el código de reenvío de Gmail va aparte');
select prueba.ok(public.recibir_correo('nadie', 'a', 'b', 'c') = 'sin_buzon', 'una dirección que no existe');
select prueba.como(null);
select prueba.falla('select count(*) from public.correos_banco', 'permission denied', 'desde afuera no se lee nada');
reset role;
select prueba.como(:'beto');
select prueba.ok((select count(*) from public.correos_banco) = 0 and (select count(*) from public.buzones) = 0 and (select count(*) from public.facturas) = 0
  and (select count(*) from public.cortes_tarjeta) = 0 and (select count(*) from public.numeros_cuenta) = 0, 'otra persona no ve nada de esto');
reset role;
select prueba.como(:'ana');
select prueba.ok((select count(*) from public.correos_banco) = 1 and (select codigo_reenvio from public.buzones) = '482913375', 'la dueña ve su aviso y el código de reenvío');
select prueba.ok(jsonb_array_length(public.exportar_datos() -> 'espacios' -> 0 -> 'facturas') >= 1
  and public.exportar_datos()::text not like '%' || (select t from bz) || '%', 'se exporta lo suyo, sin la llave del buzón');
delete from public.correos_banco;
select prueba.ok((select count(*) from public.correos_banco) = 0, 'revisado, se borra');
select prueba.ok(public.abrir_buzon((select e from kf), true) <> (select t from bz), 'la dirección se puede cambiar');
select public.cerrar_buzon((select e from kf));
select prueba.ok((select count(*) from public.buzones) = 0, 'y cerrar');
reset role;

-- ---------------------------------------------------------------- el aviso dice cuánto pagar
update public.cortes_tarjeta set fecha_limite = (select greatest(hoy + 2, corte) from kf), deuda = 9000 where cuenta_id = (select visa from kf) and corte > '2021-01-01';
delete from public.avisos where tipo = 'pago_tarjeta';
select public.evaluar_avisos_espacio((select e from kf));
select prueba.ok((select cuerpo from public.avisos where espacio_id = (select e from kf) and tipo = 'pago_tarjeta') like '%Paga RD$ %para no tener intereses%', 'el aviso de la tarjeta dice cuánto');
update public.perfiles set avisos_sin_montos = true where usuario_id = :'ana';
delete from public.avisos where tipo = 'pago_tarjeta';
select public.evaluar_avisos_espacio((select e from kf));
select prueba.ok((select cuerpo from public.avisos where espacio_id = (select e from kf) and tipo = 'pago_tarjeta') not like '%RD$%', 'y sin montos si así lo pidió');
update public.perfiles set avisos_sin_montos = false where usuario_id = :'ana';
