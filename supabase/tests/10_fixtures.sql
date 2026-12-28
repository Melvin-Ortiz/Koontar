-- Fixtures: dos personas con su espacio, creadas con las mismas funciones que usa la app.
create schema if not exists prueba;

create or replace function prueba.como(p_usuario uuid) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_usuario::text, ''), false);
  if p_usuario is null then
    execute 'set role anon';
  else
    execute 'set role authenticated';
  end if;
end;
$$;

create or replace function prueba.ok(p_cond boolean, p_msg text) returns void
language plpgsql as $$
begin
  if p_cond is distinct from true then
    raise exception 'FALLA: %', p_msg;
  end if;
  raise notice 'ok - %', p_msg;
end;
$$;

-- Ejecuta una sentencia y comprueba que falla con un error que contiene `p_espera`.
create or replace function prueba.falla(p_sql text, p_espera text, p_msg text) returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if position(p_espera in sqlerrm) > 0 then
      raise notice 'ok - %', p_msg;
      return;
    end if;
    raise exception 'FALLA: % (error inesperado: %)', p_msg, sqlerrm;
  end;
  raise exception 'FALLA: % (no falló)', p_msg;
end;
$$;

grant usage on schema prueba to anon, authenticated;
grant execute on all functions in schema prueba to anon, authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@koontar.test', '{"nombre":"Ana"}'),
  ('00000000-0000-0000-0000-00000000000b', 'beto@koontar.test', '{"nombre":"Beto"}');

select prueba.como('00000000-0000-0000-0000-00000000000a');
select public.completar_onboarding('{
  "pais": "DO", "frecuencia_cobro": "quincenal", "usa_dolares": true, "tasa_usd": "60.50",
  "experiencia": "algo", "objetivo": "ahorrar", "vista": "sencilla",
  "cuentas": [
    {"nombre": "Efectivo", "tipo": "efectivo", "saldo": "2500"},
    {"nombre": "Popular", "tipo": "banco", "institucion_id": "do-popular", "saldo": "40000.50"},
    {"nombre": "Dólares", "tipo": "banco", "moneda": "USD", "saldo": "300"},
    {"nombre": "Visa", "tipo": "tarjeta", "saldo": "12000", "limite_credito": "50000", "dia_corte": "20", "dia_pago": "15"}
  ]
}'::jsonb);
reset role;

select prueba.como('00000000-0000-0000-0000-00000000000b');
select public.completar_onboarding('{
  "pais": "DO", "frecuencia_cobro": "mensual",
  "cuentas": [{"nombre": "Billetera", "tipo": "efectivo", "saldo": "1000"}]
}'::jsonb);
reset role;

-- Atajos para las pruebas.
create or replace function prueba.espacio(p_usuario uuid) returns uuid language sql as $$
  select espacio_id from public.espacio_miembros where usuario_id = p_usuario limit 1;
$$;
create or replace function prueba.cuenta(p_espacio uuid, p_nombre text) returns uuid language sql as $$
  select id from public.cuentas where espacio_id = p_espacio and nombre = p_nombre;
$$;
create or replace function prueba.categoria(p_espacio uuid, p_nombre text) returns uuid language sql as $$
  select id from public.categorias where espacio_id = p_espacio and nombre = p_nombre;
$$;
grant execute on all functions in schema prueba to anon, authenticated;
