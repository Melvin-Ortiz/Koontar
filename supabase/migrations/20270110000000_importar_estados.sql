-- Koontar 2.0 · Importar estados de cuenta.
--
-- El archivo se lee en el teléfono o la computadora de la persona: aquí llegan solo los
-- movimientos que ella eligió. No se guarda el archivo, su nombre, su clave ni el número de
-- la cuenta.

create table public.importaciones (
  id uuid primary key default gen_random_uuid(),
  espacio_id uuid not null references public.espacios on delete cascade,
  cuenta_id uuid not null,
  institucion_id text references public.instituciones on delete set null,
  formato text not null check (formato in ('pdf', 'imagen', 'hoja', 'texto', 'ofx')),
  desde date,
  hasta date,
  saldo_inicial numeric(18, 2),
  saldo_final numeric(18, 2),
  creados integer not null default 0 check (creados >= 0),
  -- Lo que se movió en los saldos iniciales, para poder deshacer: [{cuenta_id, fecha, creada}].
  aperturas jsonb not null default '[]',
  creado_por uuid references auth.users on delete set null,
  creado_en timestamptz not null default now(),
  deshecha_en timestamptz,
  unique (espacio_id, id),
  foreign key (espacio_id, cuenta_id) references public.cuentas (espacio_id, id) on delete cascade
);
create index importaciones_espacio on public.importaciones (espacio_id, creado_en desc);
create index importaciones_cuenta on public.importaciones (espacio_id, cuenta_id);

alter table public.importaciones enable row level security;
create policy miembros_leen on public.importaciones for select to authenticated
  using (espacio_id in (select public.mis_espacios()));
revoke all on public.importaciones from anon, authenticated;
grant select on public.importaciones to authenticated;

alter table public.movimientos add column importacion_id uuid;
alter table public.movimientos add constraint movimientos_importacion_fk
  foreign key (espacio_id, importacion_id) references public.importaciones (espacio_id, id)
  on delete set null (importacion_id);
create index movimientos_importacion on public.movimientos (espacio_id, importacion_id)
  where importacion_id is not null;

-- ------------------------------------------------------------------ saldo inicial

-- Pone el saldo inicial de una cuenta en un monto y una fecha. Con cero, no hace falta
-- movimiento de apertura y se quita. Conserva la tasa que tenía la apertura.
create or replace function public._poner_apertura(p_cuenta public.cuentas, p_monto numeric,
  p_fecha date, p_importacion uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_mov uuid;
  v_tasa numeric;
begin
  select m.id, pa.tasa into v_mov, v_tasa
  from public.movimientos m join public.partidas pa on pa.movimiento_id = m.id
  where m.espacio_id = p_cuenta.espacio_id and m.tipo = 'apertura' and m.borrado_en is null
    and pa.cuenta_id = p_cuenta.id
  order by m.fecha limit 1;

  if v_mov is not null then
    delete from public.partidas where movimiento_id = v_mov;
    if p_monto = 0 then
      delete from public.movimientos where id = v_mov;
      return;
    end if;
    update public.movimientos set fecha = p_fecha where id = v_mov;
  elsif p_monto = 0 then
    return;
  else
    insert into public.movimientos (espacio_id, tipo, fecha, descripcion, solicitud_id, creado_por, importacion_id)
    values (p_cuenta.espacio_id, 'apertura', p_fecha, 'Saldo inicial', gen_random_uuid(), auth.uid(), p_importacion)
    returning id into v_mov;
  end if;
  perform public._escribir_libro(p_cuenta.espacio_id, v_mov, jsonb_build_object(
    'tipo', 'apertura', 'fecha', p_fecha, 'cuenta_id', p_cuenta.id, 'monto', p_monto::text,
    'tasa', case when v_tasa is null or v_tasa = 1 then null else v_tasa::text end
  ));
end;
$$;
revoke execute on function public._poner_apertura(public.cuentas, numeric, date, uuid)
  from public, anon, authenticated;

-- ------------------------------------------------------------------ importar

-- Registra de una vez los movimientos de un estado. Cada fila va con su solicitud_id, que la
-- app calcula a partir de la línea: volver a importar el mismo estado no duplica nada. Una
-- fila mala no tumba a las demás.
--
-- El saldo de hoy no cambia por traer historia vieja: cuando la persona abrió la cuenta y
-- escribió su saldo, ese dinero ya incluía todo lo anterior. Por eso los movimientos de esa
-- fecha o antes corren hacia atrás el saldo inicial, en vez de sumarse otra vez.
create or replace function public.importar_movimientos(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_espacio uuid := (p ->> 'espacio_id')::uuid;
  v_uid uuid := public.exigir_miembro(v_espacio);
  v_cuenta public.cuentas;
  v_imp uuid;
  v_filas jsonb := p -> 'filas';
  v_fila jsonb;
  v_n integer := 0;
  v_creados integer := 0;
  v_ya integer := 0;
  v_errores jsonb := '[]';
  v_id uuid;
  v_borrado timestamptz;
  v_solicitud uuid;
  v_vacia boolean;
  v_inicial numeric := nullif(p ->> 'saldo_inicial', '')::numeric;
  v_final numeric := nullif(p ->> 'saldo_final', '')::numeric;
  v_hasta date := nullif(p ->> 'hasta', '')::date;
  v_primera date;
  v_aperturas jsonb := '[]';
  r record;
  c public.cuentas;
  v_libro numeric;
begin
  select * into v_cuenta from public.cuentas
  where espacio_id = v_espacio and id = (p ->> 'cuenta_id')::uuid;
  if v_cuenta.id is null then
    raise exception 'cuenta_invalida' using errcode = '22023';
  end if;
  if v_cuenta.archivada_en is not null then
    raise exception 'cuenta_archivada' using errcode = '22023';
  end if;
  if jsonb_typeof(v_filas) is distinct from 'array' or jsonb_array_length(v_filas) = 0 then
    raise exception 'sin_filas' using errcode = '22023';
  end if;
  if jsonb_array_length(v_filas) > 1500 then
    raise exception 'demasiadas_filas' using errcode = '22023';
  end if;

  -- Dos importaciones a la vez en la misma cuenta moverían el saldo inicial dos veces.
  perform pg_advisory_xact_lock(hashtextextended(v_cuenta.id::text, 7));

  select not exists (
    select 1 from public.partidas pa join public.movimientos m on m.id = pa.movimiento_id
    where pa.espacio_id = v_espacio and pa.cuenta_id = v_cuenta.id and m.borrado_en is null
  ) into v_vacia;

  insert into public.importaciones (espacio_id, cuenta_id, institucion_id, formato, desde, hasta,
    saldo_inicial, saldo_final, creado_por)
  values (v_espacio, v_cuenta.id,
    (select i.id from public.instituciones i where i.id = p ->> 'institucion_id'),
    coalesce(p ->> 'formato', 'texto'), nullif(p ->> 'desde', '')::date, v_hasta,
    v_inicial, v_final, v_uid)
  returning id into v_imp;

  for v_fila in select * from jsonb_array_elements(v_filas) loop
    v_n := v_n + 1;
    begin
      v_solicitud := nullif(v_fila ->> 'solicitud_id', '')::uuid;
      if v_solicitud is null then
        raise exception 'solicitud_requerida' using errcode = '22023';
      end if;
      select id, borrado_en into v_id, v_borrado from public.movimientos
      where espacio_id = v_espacio and solicitud_id = v_solicitud;
      if v_id is not null and v_borrado is null then
        v_ya := v_ya + 1;
        continue;
      end if;
      if v_id is not null then
        -- Estaba en la papelera y la persona lo volvió a elegir: el viejo suelta su
        -- identificador y se crea uno nuevo con lo que eligió ahora.
        update public.movimientos set solicitud_id = gen_random_uuid() where id = v_id;
      end if;
      -- Un estado de cuenta es de esta cuenta: toda fila tiene que tocarla.
      if v_cuenta.id::text is distinct from v_fila ->> 'cuenta_id'
         and v_cuenta.id::text is distinct from v_fila ->> 'cuenta_destino_id' then
        raise exception 'cuenta_invalida' using errcode = '22023';
      end if;
      v_id := public.registrar_movimiento(
        (v_fila - 'espacio_id') || jsonb_build_object('espacio_id', v_espacio));
      update public.movimientos set importacion_id = v_imp where id = v_id;
      v_creados := v_creados + 1;
    exception when others then
      v_errores := v_errores || jsonb_build_object('fila', v_n - 1, 'error',
        case when sqlstate = '22023' then sqlerrm else 'no_se_pudo' end);
    end;
  end loop;

  if v_creados = 0 then
    delete from public.importaciones where id = v_imp;
    v_imp := null;
  else
    select min(fecha) into v_primera from public.movimientos
    where espacio_id = v_espacio and importacion_id = v_imp;

    if v_vacia and v_inicial is not null then
      -- Cuenta sin nada todavía: empieza con el saldo que dice el banco.
      perform public._poner_apertura(v_cuenta, v_inicial,
        least(coalesce(nullif(p ->> 'desde', '')::date, v_primera), v_primera) - 1, v_imp);
    end if;

    for r in
      select pa.cuenta_id, ap.fecha as fecha, ap.importe as monto,
             sum(pa.importe) as corrido, min(m.fecha) as primera
      from public.movimientos m
      join public.partidas pa on pa.movimiento_id = m.id
      join lateral (
        select ma.fecha, pb.importe
        from public.movimientos ma join public.partidas pb on pb.movimiento_id = ma.id
        where ma.espacio_id = v_espacio and ma.tipo = 'apertura' and ma.borrado_en is null
          and pb.cuenta_id = pa.cuenta_id
        order by ma.fecha limit 1
      ) ap on true
      where m.espacio_id = v_espacio and m.importacion_id = v_imp and m.tipo <> 'apertura'
        and m.fecha <= ap.fecha
      group by pa.cuenta_id, ap.fecha, ap.importe
    loop
      select * into c from public.cuentas where id = r.cuenta_id;
      perform public._poner_apertura(c, r.monto - r.corrido, r.primera - 1);
      v_aperturas := v_aperturas || jsonb_build_object('cuenta_id', r.cuenta_id, 'fecha', r.fecha);
    end loop;

    update public.importaciones set creados = v_creados, aperturas = v_aperturas where id = v_imp;
    perform public._anotar(v_espacio, 'importar', 'importacion', v_imp,
      jsonb_build_object('creados', v_creados));
  end if;

  if v_hasta is not null then
    select coalesce(sum(pa.importe), 0) into v_libro
    from public.partidas pa join public.movimientos m on m.id = pa.movimiento_id
    where pa.espacio_id = v_espacio and pa.cuenta_id = v_cuenta.id
      and m.estado = 'confirmado' and m.borrado_en is null and m.fecha <= v_hasta;
  end if;

  return jsonb_build_object(
    'importacion_id', v_imp,
    'creados', v_creados,
    'ya_estaban', v_ya,
    'errores', v_errores,
    'saldo_koontar', v_libro::text,
    'saldo_banco', v_final::text,
    -- La cuenta conserva su saldo de hoy: comparar con el banco no diría nada.
    'historia', exists (select 1 from jsonb_array_elements(v_aperturas) a
                        where a ->> 'cuenta_id' = v_cuenta.id::text)
  );
end;
$$;
revoke execute on function public.importar_movimientos(jsonb) from public, anon;
grant execute on function public.importar_movimientos(jsonb) to authenticated;

-- Manda a la papelera todo lo que trajo una importación y devuelve los saldos iniciales a
-- como estaban.
create or replace function public.deshacer_importacion(p_id uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare
  i public.importaciones;
  a jsonb;
  c public.cuentas;
  v_corrido numeric;
  v_monto numeric;
  v_fecha date;
  v_n integer;
begin
  select * into i from public.importaciones where id = p_id for update;
  if i.id is null then
    raise exception 'importacion_no_encontrada' using errcode = '22023';
  end if;
  perform public.exigir_miembro(i.espacio_id);
  if i.deshecha_en is not null then
    return 0;
  end if;
  if exists (
    select 1 from public.movimientos m
    where m.espacio_id = i.espacio_id and m.importacion_id = p_id and m.borrado_en is null
      and m.tipo <> 'apertura' and public.periodo_cerrado(i.espacio_id, m.fecha)
  ) then
    raise exception 'periodo_cerrado' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(i.cuenta_id::text, 7));

  for a in select * from jsonb_array_elements(i.aperturas) loop
    select * into c from public.cuentas where id = (a ->> 'cuenta_id')::uuid;
    continue when c.id is null;
    -- Solo lo que sigue vivo: si la persona borró una fila a mano, esa ya se descontó.
    select coalesce(sum(pa.importe), 0) into v_corrido
    from public.movimientos m join public.partidas pa on pa.movimiento_id = m.id
    where m.espacio_id = i.espacio_id and m.importacion_id = p_id and m.borrado_en is null
      and m.tipo <> 'apertura' and pa.cuenta_id = c.id and m.fecha <= (a ->> 'fecha')::date;
    select pa.importe, m.fecha into v_monto, v_fecha
    from public.movimientos m join public.partidas pa on pa.movimiento_id = m.id
    where m.espacio_id = i.espacio_id and m.tipo = 'apertura' and m.borrado_en is null
      and pa.cuenta_id = c.id
    order by m.fecha limit 1;
    -- La fecha vuelve a la de antes, salvo que otra importación haya dejado algo más viejo.
    select least((a ->> 'fecha')::date, min(m.fecha) - 1) into v_fecha
    from public.movimientos m join public.partidas pa on pa.movimiento_id = m.id
    where m.espacio_id = i.espacio_id and m.borrado_en is null and m.tipo <> 'apertura'
      and pa.cuenta_id = c.id and m.importacion_id is distinct from p_id;
    perform public._poner_apertura(c, coalesce(v_monto, 0) + v_corrido,
      coalesce(v_fecha, (a ->> 'fecha')::date));
  end loop;

  update public.movimientos set borrado_en = now()
  where espacio_id = i.espacio_id and importacion_id = p_id and borrado_en is null
    and tipo <> 'apertura';
  get diagnostics v_n = row_count;

  -- El saldo inicial que puso una importación se va con el último movimiento de la cuenta.
  if not exists (
    select 1 from public.movimientos m join public.partidas pa on pa.movimiento_id = m.id
    where m.espacio_id = i.espacio_id and pa.cuenta_id = i.cuenta_id
      and m.borrado_en is null and m.tipo <> 'apertura'
  ) then
    delete from public.movimientos m using public.partidas pa
    where pa.movimiento_id = m.id and pa.cuenta_id = i.cuenta_id and m.espacio_id = i.espacio_id
      and m.tipo = 'apertura' and m.importacion_id is not null and m.borrado_en is null;
  end if;
  update public.importaciones set deshecha_en = now() where id = p_id;
  perform public._anotar(i.espacio_id, 'deshacer', 'importacion', p_id);
  return v_n;
end;
$$;
revoke execute on function public.deshacer_importacion(uuid) from public, anon;
grant execute on function public.deshacer_importacion(uuid) to authenticated;

-- ------------------------------------------------------------------ exportar

-- Igual que antes, con las importaciones.
create or replace function public.exportar_datos() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := public.usuario_actual();
  r jsonb;
begin
  select jsonb_build_object(
    'generado_en', now(),
    'perfil', (select to_jsonb(p) - 'usuario_id' from public.perfiles p where p.usuario_id = v_uid),
    'aceptaciones', (select coalesce(jsonb_agg(to_jsonb(a) - 'usuario_id'), '[]') from public.aceptaciones_legales a where a.usuario_id = v_uid),
    'espacios', (select coalesce(jsonb_agg(jsonb_build_object(
      'espacio', to_jsonb(e),
      'cuentas', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from public.cuentas c where c.espacio_id = e.id),
      'categorias', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from public.categorias c where c.espacio_id = e.id),
      'movimientos', (select coalesce(jsonb_agg(to_jsonb(m) || jsonb_build_object(
          'partidas', (select jsonb_agg(to_jsonb(pa) - 'espacio_id') from public.partidas pa where pa.movimiento_id = m.id),
          'categorias', (select jsonb_agg(to_jsonb(x) - 'espacio_id') from public.movimiento_categorias x where x.movimiento_id = m.id)
        )), '[]') from public.movimientos m where m.espacio_id = e.id),
      'importaciones', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.importaciones t where t.espacio_id = e.id),
      'tasas_cambio', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.tasas_cambio t where t.espacio_id = e.id),
      'presupuestos', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.presupuestos t where t.espacio_id = e.id),
      'metas', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.metas t where t.espacio_id = e.id),
      'aportes', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.meta_aportes t where t.espacio_id = e.id),
      'sanes', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.sanes t where t.espacio_id = e.id),
      'recurrentes', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.recurrentes t where t.espacio_id = e.id),
      'etiquetas', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.etiquetas t where t.espacio_id = e.id),
      'valoraciones', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.valoraciones t where t.espacio_id = e.id),
      'cierres', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.cierres t where t.espacio_id = e.id)
    )), '[]') from public.espacios e where e.id in (select espacio_id from public.espacio_miembros where usuario_id = v_uid))
  ) into r;
  return r;
end;
$$;
revoke execute on function public.exportar_datos() from public, anon;
grant execute on function public.exportar_datos() to authenticated;

-- ------------------------------------------------------------------ más instituciones

-- El resto de las entidades de intermediación que atienden personas, según el registro de la
-- Superintendencia de Bancos (diciembre de 2026).
insert into public.instituciones (id, pais, nombre, tipo, orden) values
  ('do-lopezdeharo', 'DO', 'Banco López de Haro', 'banco', 14),
  ('do-citi', 'DO', 'Citi', 'banco', 15),
  ('do-jmmb', 'DO', 'JMMB Bank', 'banco', 16),
  ('do-adopem', 'DO', 'Banco Adopem', 'banco', 17),
  ('do-banfondesa', 'DO', 'Banfondesa', 'banco', 17),
  ('do-union', 'DO', 'Banco Unión', 'banco', 17),
  ('do-motorcredito', 'DO', 'Motor Crédito', 'banco', 18),
  ('do-confisa', 'DO', 'Banco Confisa', 'banco', 18),
  ('do-fihogar', 'DO', 'Banco Fihogar', 'banco', 18),
  ('do-alaver', 'DO', 'Alaver', 'asociacion', 23),
  ('do-duarte', 'DO', 'Asociación Duarte', 'asociacion', 24),
  ('do-mocana', 'DO', 'Asociación Mocana', 'asociacion', 25),
  ('do-bonao', 'DO', 'Asociación Bonao', 'asociacion', 26),
  ('do-romana', 'DO', 'Asociación Romana', 'asociacion', 27),
  ('do-peravia', 'DO', 'Asociación Peravia', 'asociacion', 28),
  ('do-maguana', 'DO', 'Asociación Maguana', 'asociacion', 29)
on conflict (id) do nothing;
