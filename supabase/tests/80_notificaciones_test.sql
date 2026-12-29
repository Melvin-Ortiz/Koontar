-- Notificaciones: quién registra un equipo, a quién le llega cada aviso y que nada salga doble.
\set ana '00000000-0000-0000-0000-00000000000a'
\set beto '00000000-0000-0000-0000-00000000000b'
\set equipo 'https://fcm.googleapis.com/fcm/send/abc:123'
\set llaves '{"p256dh":"BPp256","auth":"clave"}'

create temp table kn as
select (select espacio_id from public.espacio_miembros where usuario_id = :'ana' order by espacio_id limit 1) as e;
grant select on kn to authenticated;
delete from public.avisos;
delete from public.preferencias_avisos;
update public.perfiles set silencio_desde = null, silencio_hasta = null;

create or replace function prueba.aviso(p_espacio uuid, p_clave text, p_tipo text default 'cuota_san') returns void
language sql as $$
  insert into public.avisos (espacio_id, tipo, titulo, cuerpo, ruta, clave, fecha)
  values (p_espacio, p_tipo, 'Aviso ' || p_clave, 'Es hoy.', '/plan', p_clave, current_date);
$$;

-- ---------------------------------------------------------------- registrar
select prueba.como(:'ana');
select public.registrar_dispositivo(:'equipo', 'web', :'llaves');
select public.registrar_dispositivo(:'equipo', 'web', :'llaves');
select prueba.ok((select count(*) from public.dispositivos) = 1, 'registrar dos veces deja un equipo');
select prueba.falla(format('select public.registrar_dispositivo(%L, %L, %L)', 'https://169.254.169.254/latest', 'web', :'llaves'), 'dispositivo_invalido', 'una dirección cualquiera no entra');
select prueba.falla(format('select public.registrar_dispositivo(%L, %L, %L)', 'https://fcm.googleapis.com.malo.test/x', 'web', :'llaves'), 'dispositivo_invalido', 'ni una que se parece');
select prueba.falla(format('select public.registrar_dispositivo(%L, %L, %L)', 'https://fcm.googleapis.com@malo.test/x', 'web', :'llaves'), 'dispositivo_invalido', 'ni una con el nombre escondido');
select prueba.falla(format('select public.registrar_dispositivo(%L, %L)', :'equipo' || '9', 'web'), 'dispositivos_web_llaves', 'ni sin llaves');
select prueba.falla(format('insert into public.dispositivos (usuario_id, token, plataforma) values (%L, %L, %L)', :'ana', 'tokentokentoken', 'ios'), 'permission denied', 'nadie se salta la función');
select prueba.falla('select * from public.envio_notificaciones', 'permission denied', 'las llaves no se leen');
select prueba.falla('select public.tomar_notificaciones()', 'permission denied', 'la app no toma avisos');
select prueba.falla('select public.preparar_envio(null, null, null)', 'permission denied', 'ni las llaves');
select prueba.falla('select public.encender_notificaciones(''https://x.supabase.co'')', 'permission denied', 'ni enciende el envío');
select prueba.ok(public.llave_notificaciones() is null, 'sin encender, no hay llave');
select public.registrar_dispositivo('https://web.push.apple.com/' || n, 'web', :'llaves') from generate_series(1, 11) n;
select prueba.ok((select count(*) from public.dispositivos) = 10, 'diez equipos como mucho');
delete from public.dispositivos;
select public.registrar_dispositivo(:'equipo', 'web', :'llaves');
reset role;
select prueba.como(:'beto');
select prueba.ok((select count(*) from public.dispositivos) = 0, 'beto no ve el equipo de ana');
delete from public.dispositivos;
reset role;
select prueba.ok((select count(*) from public.dispositivos) = 1, 'ni lo puede quitar');

-- ---------------------------------------------------------------- llaves
select prueba.ok(not public.encender_notificaciones('https://demo.supabase.co/'), 'encender sin red no falla');
select prueba.ok((select direccion from public.envio_notificaciones) = 'https://demo.supabase.co/functions/v1/notificar', 'y guarda la dirección');
select prueba.ok(public.preparar_envio('otro', 'p', 'q') is null and (select publica is null from public.envio_notificaciones), 'sin el secreto no hay llaves');
select prueba.ok(public.preparar_envio(null, 'p', 'q') is null, 'ni con el secreto vacío');
select prueba.ok(public.preparar_envio(secreto, 'p', 'q') ->> 'publica' = 'p', 'la primera vez se guardan') from public.envio_notificaciones;
select prueba.ok(public.preparar_envio(secreto, 'x', 'y') ->> 'privada' = 'q', 'y después no cambian') from public.envio_notificaciones;
select prueba.como(:'ana');
select prueba.ok(public.llave_notificaciones() = 'p', 'la app lee solo la pública');
reset role;

-- ---------------------------------------------------------------- a quién y cuándo
select prueba.aviso(e, 'n1') from kn;
create temp table tn as select public.tomar_notificaciones() as r;
select prueba.ok(jsonb_array_length(r) = 1 and r -> 0 ->> 'token' = :'equipo' and r -> 0 -> 'avisos' -> 0 ->> 'titulo' = 'Aviso n1'
  and r -> 0 -> 'llaves' ->> 'auth' = 'clave', 'el aviso va al equipo de ana') from tn;
select prueba.ok(public.tomar_notificaciones() = '[]', 'y no sale dos veces');

insert into public.preferencias_avisos (usuario_id, tipo, activo, push) values (:'ana', 'cuota_san', true, false);
select prueba.aviso(e, 'n2') from kn;
select prueba.ok(public.tomar_notificaciones() = '[]', 'apagado como notificación, no sale');
delete from public.preferencias_avisos;

select prueba.aviso(e, 'n3') from kn;
update public.avisos set leido_en = now() where clave = 'n3';
select prueba.aviso(e, 'n4') from kn;
update public.avisos set creado_en = now() - interval '1 day' where clave = 'n4';
select prueba.ok(public.tomar_notificaciones() = '[]', 'lo leído y lo viejo no interrumpe');
select prueba.ok((select count(*) from public.avisos where enviado_en is null) = 0, 'y no se vuelve a intentar');

update public.perfiles set (silencio_desde, silencio_hasta) = (
  select h, (h + 1) % 24 from (select extract(hour from now() at time zone x.zona_horaria)::int as h
    from public.espacios x, kn where x.id = kn.e) s) where usuario_id = :'ana';
select prueba.aviso(e, 'n5') from kn;
select prueba.ok(public.tomar_notificaciones() = '[]', 'en horas de silencio tampoco');
update public.perfiles set silencio_desde = null, silencio_hasta = null where usuario_id = :'ana';

select public.olvidar_dispositivos(array[:'equipo']);
select prueba.ok((select count(*) from public.dispositivos) = 0, 'una dirección muerta se olvida');

-- ---------------------------------------------------------------- otra persona en el mismo equipo
select prueba.como(:'ana');
select public.registrar_dispositivo(:'equipo', 'web', :'llaves');
reset role;
select prueba.como(:'beto');
select public.registrar_dispositivo(:'equipo', 'web', :'llaves');
reset role;
select prueba.ok((select usuario_id from public.dispositivos where token = :'equipo') = :'beto', 'el equipo queda de quien entró último');
delete from public.dispositivos;
delete from public.envio_notificaciones;
delete from public.avisos;
