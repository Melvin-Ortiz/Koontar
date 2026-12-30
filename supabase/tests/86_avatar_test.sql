-- La foto del perfil: cada quien pone la suya, y solo entra una imagen pequeña o un avatar.
\set eva '00000000-0000-0000-0000-0000000000e1'
\set leo '00000000-0000-0000-0000-0000000000e2'
insert into auth.users (id, email) values (:'eva', 'eva@koontar.test'), (:'leo', 'leo@koontar.test');
select prueba.como(:'eva');

update public.perfiles set avatar = 'persona-3' where usuario_id = :'eva';
select prueba.ok((select avatar from public.perfiles) = 'persona-3', 'guarda un avatar de la app');
update public.perfiles set avatar = 'data:image/webp;base64,UklGRg==' where usuario_id = :'eva';
select prueba.ok((select avatar from public.perfiles) like 'data:image/webp%', 'guarda una foto');

select prueba.falla($$update public.perfiles set avatar = 'https://ejemplo.test/yo.png'$$, 'perfiles_avatar_check', 'no acepta un enlace de fuera');
select prueba.falla($$update public.perfiles set avatar = 'data:image/svg+xml;base64,PHN2Zz4='$$, 'perfiles_avatar_check', 'ni un dibujo que pueda traer código');
select prueba.falla($$update public.perfiles set avatar = 'data:image/jpeg;base64,' || repeat('A', 90000)$$, 'perfiles_avatar_check', 'ni una foto pesada');

select prueba.como(:'leo');
update public.perfiles set avatar = 'persona-1' where usuario_id = :'eva';
select prueba.ok((select count(*) from public.perfiles where avatar is not null) = 0, 'nadie ve la foto de otra persona');
reset role;
select prueba.ok((select avatar from public.perfiles where usuario_id = :'eva') like 'data:image/webp%', 'ni se la cambia');
