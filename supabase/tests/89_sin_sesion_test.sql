-- Los trabajos de cada hora corren sin sesión de nadie. Las demás pruebas dejan a alguien
-- conectado, y eso escondió que los avisos no se creaban nunca.
\set hugo '00000000-0000-0000-0000-0000000000ab'
insert into auth.users (id, email) values (:'hugo', 'hugo@koontar.test');
select prueba.como(:'hugo');
create temp table hh as select public.completar_onboarding(jsonb_build_object(
  'pais', 'DO', 'frecuencia_cobro', 'mensual', 'usa_dolares', true, 'tasa_usd', '60',
  'cuentas', jsonb_build_array(jsonb_build_object('nombre', 'Banco', 'tipo', 'banco', 'saldo', '100000')))) as e;
select public.crear_cuenta(jsonb_build_object('espacio_id', e, 'nombre', 'Dólares', 'tipo', 'ahorro', 'moneda', 'USD')) from hh;
create temp table hd as select e, public.crear_san(jsonb_build_object('espacio_id', e, 'nombre', 'Oficina', 'cuota', '2000',
    'frecuencia', 'mensual', 'fecha_inicio', current_date + 1, 'participantes', 3, 'mi_turno', 2)) as san,
  (select id from public.cuentas where espacio_id = e and nombre = 'Banco') as banco,
  (select id from public.cuentas where espacio_id = e and nombre = 'Dólares') as dolares from hh;
insert into public.recurrentes (espacio_id, tipo, descripcion, monto, cuenta_id, cuenta_destino_id, frecuencia, proxima_fecha)
  select e, 'gasto', 'Internet', 2000, banco, null::uuid, 'mensual', current_date + 2 from hd
  union all select e, 'transferencia', 'Ahorro', 6000, banco, dolares, 'mensual', current_date from hd;
insert into public.metas (espacio_id, nombre, objetivo, fecha_objetivo) select e, 'Viaje', 50000, current_date + 90 from hd;
reset role;

-- Nadie conectado.
select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claims', '', false);
select prueba.ok(auth.uid() is null, 'no hay sesión');
create temp table antes as select coalesce(max(id), 0) as id from public.ejecuciones;
select public.trabajo_recurrentes();
select public._trabajo_avisos(prueba.a_las(h)) from generate_series(0, 23) h;
select public.trabajo_limpieza();
select prueba.ok(not exists (select 1 from public.ejecuciones where id > (select id from antes) and (errores > 0 or fin is null)),
  'ningún trabajo falla sin sesión: ' || coalesce((select string_agg(detalle::text, ' ') from public.ejecuciones
    where id > (select id from antes) and errores > 0), ''));
select prueba.ok((select array_agg(distinct tipo order by tipo) from public.avisos where espacio_id = (select e from hd))
  @> array['cuota_san', 'factura_proxima'], 'los avisos de pagos se crean');
select prueba.ok((select count(*) from public.movimientos where espacio_id = (select e from hd) and descripcion = 'Ahorro'
  and estado = 'por_confirmar') = 1, 'el pase entre monedas se crea');
select prueba.ok(auth.uid() is null, 'el trabajo no deja a nadie conectado');
-- Y a cada quien lo suyo: el nombre de quien es dueño no se cuela en otro espacio.
select prueba.ok(not exists (select 1 from public.avisos a where a.espacio_id <> (select e from hd) and a.titulo like '%Oficina%'),
  'los avisos no pasan de un espacio a otro');
