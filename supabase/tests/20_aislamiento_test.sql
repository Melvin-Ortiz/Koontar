-- Seguridad entre espacios: Beto nunca ve ni toca nada de Ana, y sin sesión no se ve nada.
\set ana '00000000-0000-0000-0000-00000000000a'
\set beto '00000000-0000-0000-0000-00000000000b'

-- Toda tabla de public tiene RLS.
select prueba.ok(not exists (
  select 1 from pg_tables where schemaname = 'public' and not rowsecurity
), 'todas las tablas de public tienen RLS');

-- Ninguna función de public se puede ejecutar sin sesión, salvo las inmutables de cálculo.
select prueba.ok(not exists (
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
    and p.proname not in ('sumar_periodo', 'es_pasivo', '_dia_del_mes')
    and p.prolang <> (select oid from pg_language where lanname = 'internal')
), 'anon no ejecuta funciones de public: ' || coalesce((
  select string_agg(p.proname, ', ') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
    and p.proname not in ('sumar_periodo', 'es_pasivo', '_dia_del_mes')), ''));

-- Funciones internas (con guion bajo) no las ejecuta authenticated.
select prueba.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname like '\_%' and p.proname <> '_dia_del_mes'
    and has_function_privilege('authenticated', p.oid, 'execute')
), 'authenticated no ejecuta funciones internas');

-- Trabajos programados: solo el servidor.
select prueba.ok(not has_function_privilege('authenticated', 'public.trabajo_avisos()', 'execute'),
  'authenticated no lanza trabajos programados');

select prueba.como(null);
select prueba.falla('select * from public.espacios', 'permission denied', 'anon no lee espacios');
select prueba.falla('select * from public.movimientos', 'permission denied', 'anon no lee movimientos');
select prueba.falla($$select public.registrar_movimiento('{}')$$, 'permission denied', 'anon no registra');
reset role;

select prueba.como(:'beto');
select prueba.ok((select count(*) from public.espacios) = 1, 'Beto ve solo su espacio');
select prueba.ok((select count(*) from public.cuentas) = 1, 'Beto ve solo su cuenta');
select prueba.ok((select count(*) from public.partidas) = 1, 'Beto ve solo sus partidas');
select prueba.ok((select count(*) from public.categorias where espacio_id <> prueba.espacio(:'beto')) = 0,
  'Beto no ve categorías ajenas');
select prueba.ok((select count(*) from public.perfiles) = 1, 'Beto ve solo su perfil');
reset role;

-- Ataques con identificadores de Ana a mano.
create temp table ids as select
  prueba.espacio(:'ana') as e_ana,
  prueba.espacio(:'beto') as e_beto,
  prueba.cuenta(prueba.espacio(:'ana'), 'Popular') as c_ana,
  prueba.cuenta(prueba.espacio(:'beto'), 'Billetera') as c_beto,
  prueba.categoria(prueba.espacio(:'ana'), 'Supermercado') as cat_ana,
  prueba.categoria(prueba.espacio(:'beto'), 'Supermercado') as cat_beto;
grant select on ids to authenticated, anon;

select prueba.como(:'beto');
select prueba.falla(format($$select public.registrar_movimiento('{"espacio_id":"%s","tipo":"gasto","cuenta_id":"%s","monto":"10"}')$$,
  (select e_ana from ids), (select c_ana from ids)), 'sin_acceso', 'Beto no registra en el espacio de Ana');
select prueba.falla(format($$select public.registrar_movimiento('{"espacio_id":"%s","tipo":"gasto","cuenta_id":"%s","monto":"10"}')$$,
  (select e_beto from ids), (select c_ana from ids)), 'cuenta_invalida', 'Beto no gasta desde la cuenta de Ana');
select prueba.falla(format($$select public.registrar_movimiento('{"espacio_id":"%s","tipo":"transferencia","cuenta_id":"%s","cuenta_destino_id":"%s","monto":"10"}')$$,
  (select e_beto from ids), (select c_beto from ids), (select c_ana from ids)), 'cuenta_destino_invalida',
  'Beto no transfiere a la cuenta de Ana');
select prueba.falla(format($$select public.registrar_movimiento('{"espacio_id":"%s","tipo":"gasto","cuenta_id":"%s","monto":"10","categoria_id":"%s"}')$$,
  (select e_beto from ids), (select c_beto from ids), (select cat_ana from ids)), 'categoria_invalida',
  'Beto no usa una categoría de Ana');
select prueba.falla(format($$insert into public.espacio_miembros (espacio_id, usuario_id) values ('%s', '%s')$$,
  (select e_ana from ids), :'beto'), 'permission denied', 'Beto no se une al espacio de Ana');
select prueba.falla(format($$insert into public.categorias (espacio_id, nombre, tipo) values ('%s', 'Mía', 'gasto')$$,
  (select e_ana from ids)), 'row-level security', 'Beto no crea categorías en el espacio de Ana');
select prueba.falla(format($$insert into public.presupuestos (espacio_id, periodo, categoria_id, monto) values ('%s', '2027-01-01', '%s', 100)$$,
  (select e_beto from ids), (select cat_ana from ids)), 'violates foreign key', 'Beto no presupuesta una categoría de Ana');
select prueba.falla(format($$insert into public.metas (espacio_id, nombre, objetivo, cuenta_id) values ('%s', 'x', 100, '%s')$$,
  (select e_beto from ids), (select c_ana from ids)), 'violates foreign key', 'Beto no ata una meta a la cuenta de Ana');
update public.cuentas set nombre = 'hackeada' where id = (select c_ana from ids);
update public.espacios set nombre = 'x' where id = (select e_ana from ids);
reset role;
select prueba.ok((select nombre from public.cuentas where id = (select c_ana from ids)) = 'Popular', 'Beto no renombra la cuenta de Ana');
select prueba.ok((select nombre from public.espacios where id = (select e_ana from ids)) = 'Mis finanzas', 'Beto no edita el espacio de Ana');
select prueba.como(:'beto');
select prueba.falla(format($$update public.perfiles set espacio_activo = '%s' where usuario_id = '%s'$$,
  (select e_ana from ids), :'beto'), 'sin_acceso', 'Beto no pone el espacio de Ana como activo');
select prueba.falla(format($$select public.proximo_cobro('%s')$$, (select e_ana from ids)), 'permission denied',
  'Beto no lee el próximo cobro de Ana');
select prueba.falla(format($$select public.hoy_espacio('%s')$$, (select e_ana from ids)), 'permission denied',
  'Beto no lee la fecha local de Ana');
select prueba.falla(format($$select public.tasa_vigente('%s', 'USD', current_date)$$, (select e_ana from ids)),
  'permission denied', 'Beto no lee la tasa del dólar de Ana');
reset role;
create temp table meta_ana as
  with m as (insert into public.metas (espacio_id, nombre, objetivo)
             values ((select e_ana from ids), 'Viaje de Ana', 1000) returning id)
  select id from m;
grant select on meta_ana to authenticated;
select prueba.como(:'beto');
select prueba.falla(format($$select public.apartado_meta('%s')$$, (select id from meta_ana)),
  'sin_acceso', 'Beto no lee lo apartado en una meta de Ana');
select prueba.ok((select count(*) from public.cuentas where espacio_id = (select e_ana from ids)) = 0,
  'con espacio activo ajeno Beto sigue sin ver nada de Ana');
select prueba.falla(format($$select public.inicio('%s')$$, (select e_ana from ids)), 'sin_acceso',
  'Beto no lee el inicio de Ana');
select prueba.falla(format($$select public.buscar_movimientos('%s')$$, (select e_ana from ids)), 'sin_acceso',
  'Beto no busca movimientos de Ana');
select prueba.falla(format($$select public.archivar_cuenta('%s')$$, (select c_ana from ids)), 'sin_acceso',
  'Beto no archiva cuentas de Ana');
select prueba.ok(jsonb_array_length(public.exportar_datos()->'espacios') = 1, 'exportar solo trae lo propio');
reset role;
