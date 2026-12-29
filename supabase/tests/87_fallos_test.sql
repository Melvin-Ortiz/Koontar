-- Fallos de la app: se cuentan sin decir quién ni con qué cifras, y nadie los lee desde la app.
\set ana '00000000-0000-0000-0000-00000000000a'
\set beto '00000000-0000-0000-0000-00000000000b'

select prueba.como(:'ana');
select public.anotar_fallo('2.4.0', 'web', '/cuenta/9419727a-f1f2-434c-abe6-f97a7c40330d',
  'TypeError: no pude leer "Colmado" de ana@correo.com por RD$ 1,250.75');
select prueba.como(:'beto');
select public.anotar_fallo('2.4.0', 'web', '/cuenta/0419727a-f1f2-434c-abe6-f97a7c40330d',
  'TypeError: no pude leer "Farmacia" de beto@correo.com por RD$ 80.00');
select public.anotar_fallo('2.4.0', 'nevera', '/', 'Error: x');
select public.anotar_fallo('2.4.0', 'web', '/', '   ');
select prueba.falla('select * from public.fallos_app', 'permission denied', 'los fallos no se leen desde la app');
select prueba.falla('insert into public.fallos_app (huella, version, plataforma, pantalla, mensaje) values (''a'', ''1'', ''web'', ''/'', ''x'')',
  'permission denied', 'ni se escriben sin la función');
reset role;
select prueba.ok(count(*) = 1 and max(veces) = 2, 'dos personas con el mismo fallo son una fila') from public.fallos_app;
select prueba.ok(mensaje = 'TypeError: no pude leer … de … por RD$ 0' and pantalla = '/cuenta/…',
  'sin nombres, correos, cifras ni identificadores: ' || pantalla || ' ' || mensaje) from public.fallos_app;

-- El tope de cada día.
insert into public.fallos_app (huella, version, plataforma, pantalla, mensaje)
select 'h' || n, '1', 'web', '/', 'm' from generate_series(1, 199) n;
select prueba.como(:'ana');
select public.anotar_fallo('2.4.0', 'web', '/', 'Error: uno nuevo');
reset role;
select prueba.ok(count(*) = 200, 'nadie llena la base con fallos inventados') from public.fallos_app;
delete from public.fallos_app where true;
