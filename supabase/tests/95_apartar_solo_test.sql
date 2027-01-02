-- Apartar solo: aparta cada vez que toca, una sola vez, sin pasar de lo que hay ni de la meta.
\set nora '00000000-0000-0000-0000-0000000000e9'
insert into auth.users (id, email) values (:'nora', 'nora@koontar.test');
select prueba.como(:'nora');
create temp table ne as select public.completar_onboarding(jsonb_build_object(
  'pais', 'DO', 'frecuencia_cobro', 'irregular',
  'cuentas', jsonb_build_array(jsonb_build_object('nombre', 'Efectivo', 'tipo', 'efectivo', 'saldo', '10000')))) as e;
grant select on ne to authenticated;
insert into public.metas (espacio_id, nombre, objetivo) values ((select e from ne), 'Nevera', 9000);
create temp table nm as select id from public.metas where espacio_id = (select e from ne);
grant select on nm to authenticated;

select prueba.falla(format($$update public.metas set aparta_monto = 100 where id = '%s'$$, (select id from nm)),
  'metas_aparta_completo', 'no se guarda a medias');
update public.metas set aparta_monto = 4000, aparta_cada = 'mensual', aparta_dia = 31,
  aparta_proxima = current_date where id = (select id from nm);
select prueba.falla('select public.trabajo_apartados()', 'permission denied', 'nadie corre el trabajo a mano');
reset role;

select public.trabajo_apartados();
select public.trabajo_apartados();
select prueba.ok(public.apartado_meta((select id from nm)) = 4000, 'aparta una vez el día que toca');
select prueba.ok((select aparta_proxima = public._en_su_dia(
    public.sumar_periodo(current_date, 'mensual', 1), 'mensual', 31::smallint)
  from public.metas where id = (select id from nm)), 'y deja lista la del mes que viene, en su día');

-- Parado tres meses: una vez, no tres.
update public.metas set aparta_proxima = current_date - 95 where id = (select id from nm);
select public.trabajo_apartados();
select prueba.ok(public.apartado_meta((select id from nm)) = 8000, 'lo atrasado no se junta');

-- Lo último que falta es menos que lo de siempre, y al completarse se apaga.
update public.metas set aparta_proxima = current_date - 1 where id = (select id from nm);
select public.trabajo_apartados();
select prueba.ok(public.apartado_meta((select id from nm)) = 9000, 'no pasa de la meta');
select prueba.ok((select completada_en is not null and aparta_monto is null and aparta_proxima is null
  from public.metas where id = (select id from nm)), 'y se apaga al lograrla');

-- Sin dinero: avisa y sigue el mes que viene.
update public.metas set objetivo = 90000, completada_en = null, aparta_monto = 5000, aparta_cada = 'quincenal',
  aparta_dia = 15, aparta_proxima = current_date where id = (select id from nm);
select public.trabajo_apartados();
select prueba.ok(public.apartado_meta((select id from nm)) = 9000, 'no aparta lo que no hay');
select prueba.ok((select count(*) from public.avisos where clave like 'apartar_solo:%'
  and espacio_id = (select e from ne)) = 1, 'lo dice con un aviso');
select prueba.ok((select aparta_proxima > current_date from public.metas
  where id = (select id from nm)), 'y vuelve a intentarlo la próxima');

-- Archivada no aparta.
update public.metas set archivada_en = now(), aparta_monto = 100,
  aparta_proxima = current_date where id = (select id from nm);
select public.trabajo_apartados();
select prueba.ok(public.apartado_meta((select id from nm)) = 9000, 'una meta archivada no aparta');
select prueba.ok((select bool_and(errores = 0) from public.ejecuciones where trabajo = 'apartados'), 'sin errores');
