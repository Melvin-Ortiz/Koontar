-- El plan de deudas: uno por espacio, con un extra o con una fecha, y solo de quien es.
\set ana '00000000-0000-0000-0000-0000000000d1'
\set luz '00000000-0000-0000-0000-0000000000d2'
insert into auth.users (id, email) values (:'ana', 'ana-plan@koontar.test'), (:'luz', 'luz-plan@koontar.test');
select prueba.como(:'ana');
select public.completar_onboarding('{"nombre":"Ana","pais":"DO","moneda":"DOP"}'::jsonb) as esp \gset

insert into public.planes_deudas (espacio_id, estrategia, extra) values (:'esp', 'avalancha', 2500);
insert into public.planes_deudas (espacio_id, estrategia, extra, fecha) values (:'esp', 'bola_de_nieve', null, '2028-12-01')
  on conflict (espacio_id) do update set estrategia = excluded.estrategia, extra = excluded.extra, fecha = excluded.fecha;
select prueba.ok((select count(*) = 1 and bool_and(extra is null and fecha = '2028-12-01') from public.planes_deudas), 'cambiar el plan no crea otro');
select prueba.falla(format($$update public.planes_deudas set extra = 100 where espacio_id = %L$$, :'esp'), 'plan_con_extra_o_fecha', 'un extra y una fecha a la vez se contradicen');
select prueba.falla(format($$update public.planes_deudas set fecha = null where espacio_id = %L$$, :'esp'), 'plan_con_extra_o_fecha', 'ni ninguno de los dos');
select prueba.ok(public.exportar_datos() #>> '{espacios,0,planes_deudas,fecha}' = '2028-12-01', 'sale al descargar los datos');

select prueba.como(:'luz');
select prueba.ok((select count(*) = 0 from public.planes_deudas), 'otra persona no lo ve');
delete from public.planes_deudas where espacio_id = :'esp';
select prueba.falla(format($$insert into public.planes_deudas (espacio_id, extra) values (%L, 1)$$, :'esp'), 'row-level security', 'ni puede ponerle uno');
reset role;
select prueba.ok((select count(*) = 1 from public.planes_deudas), 'ni lo borra');
