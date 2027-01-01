-- Un nombre de hasta 60 letras se guarda entero en todas partes; de 61, no.
\set lara '00000000-0000-0000-0000-0000000000f3'
\set largo 'María Altagracia de los Santos Encarnación Rodríguez Rosario'

select prueba.ok(char_length(:'largo') = 60, 'el nombre de prueba mide 60');
insert into auth.users (id, email) values (:'lara', 'lara@koontar.test');
select prueba.como(:'lara');
create temp table l as select public.completar_onboarding(jsonb_build_object(
  'pais', 'DO', 'frecuencia_cobro', 'irregular',
  'cuentas', jsonb_build_array(jsonb_build_object('nombre', :'largo', 'tipo', 'efectivo', 'saldo', '100')))) as e;
select prueba.ok((select nombre from public.cuentas where espacio_id = (select e from l)) = :'largo',
  'una cuenta guarda sus 60 letras');

create temp table s as select public.crear_san(jsonb_build_object('espacio_id', (select e from l),
  'nombre', :'largo', 'cuota', '100', 'frecuencia', 'mensual', 'fecha_inicio', current_date,
  'participantes', 3, 'mi_turno', 2, 'nombres', jsonb_build_array(:'largo', 'Tú', 'Ana'))) as id;
select prueba.ok((select nombre from public.sanes where id = (select id from s)) = :'largo', 'un SAN también');
select prueba.ok((select nombre from public.san_participantes where san_id = (select id from s) and turno = 1)
  = :'largo', 'y quien participa en él');
select prueba.ok((select bool_and(char_length(nombre) <= 60) from public.cuentas
  where espacio_id = (select e from l)), 'la cuenta del SAN no se pasa aunque lleve "SAN " delante');

do $$ begin
  update public.cuentas set nombre = repeat('a', 61) where espacio_id = (select e from l);
  raise exception 'pasó un nombre de 61';
exception when check_violation then null; end $$;
select prueba.ok(true, 'uno de 61 no entra');
reset role;
