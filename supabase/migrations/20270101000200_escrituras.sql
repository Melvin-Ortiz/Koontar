-- Koontar 2.0 · Escrituras de dinero. Solo estas funciones escriben en movimientos,
-- partidas y movimiento_categorias. Son transaccionales e idempotentes.

-- Convierte un texto decimal en numeric, o error con un código que la app traduce.
create or replace function public._monto(p_valor text, p_campo text default 'monto',
  p_permitir_negativo boolean default false) returns numeric
language plpgsql immutable as $$
declare
  v numeric;
begin
  if p_valor is null or btrim(p_valor) = '' then
    raise exception 'monto_requerido:%', p_campo using errcode = '22023';
  end if;
  if btrim(p_valor) !~ '^-?\d{1,15}(\.\d{1,2})?$' then
    raise exception 'monto_invalido:%', p_campo using errcode = '22023';
  end if;
  v := btrim(p_valor)::numeric;
  if v = 0 or (v < 0 and not p_permitir_negativo) then
    raise exception 'monto_invalido:%', p_campo using errcode = '22023';
  end if;
  return v;
end;
$$;
revoke execute on function public._monto(text, text, boolean) from public, anon, authenticated;

-- La tasa vigente de una moneda en una fecha (1 si es la moneda base).
create or replace function public.tasa_vigente(p_espacio uuid, p_moneda text, p_fecha date)
returns numeric
language plpgsql stable security definer set search_path = public as $$
declare
  base text;
  t numeric;
begin
  select moneda_base into base from public.espacios where id = p_espacio;
  if base = p_moneda then
    return 1;
  end if;
  select tasa into t from public.tasas_cambio
  where espacio_id = p_espacio and moneda = p_moneda and fecha <= p_fecha
  order by fecha desc limit 1;
  if t is null then
    select tasa into t from public.tasas_cambio
    where espacio_id = p_espacio and moneda = p_moneda
    order by fecha asc limit 1;
  end if;
  if t is null then
    raise exception 'tasa_requerida:%', p_moneda using errcode = '22023';
  end if;
  return t;
end;
$$;
revoke execute on function public.tasa_vigente(uuid, text, date) from public, anon;
grant execute on function public.tasa_vigente(uuid, text, date) to authenticated, service_role;

create or replace function public.fijar_tasa(p_espacio uuid, p_moneda text, p_tasa text,
  p_fecha date default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  t numeric;
begin
  perform public.exigir_miembro(p_espacio);
  if p_tasa !~ '^\d{1,10}(\.\d{1,8})?$' or p_tasa::numeric <= 0 then
    raise exception 'tasa_invalida' using errcode = '22023';
  end if;
  t := p_tasa::numeric;
  insert into public.tasas_cambio (espacio_id, moneda, fecha, tasa)
  values (p_espacio, p_moneda, coalesce(p_fecha, public.hoy_espacio(p_espacio)), t)
  on conflict (espacio_id, moneda, fecha) do update set tasa = excluded.tasa, creado_en = now();
end;
$$;
revoke execute on function public.fijar_tasa(uuid, text, text, date) from public, anon;
grant execute on function public.fijar_tasa(uuid, text, text, date) to authenticated;

create or replace function public._categoria_sistema(p_espacio uuid, p_sistema text) returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.categorias where espacio_id = p_espacio and sistema = p_sistema;
$$;
revoke execute on function public._categoria_sistema(uuid, text) from public, anon, authenticated;

-- Escribe partidas, clasificación y etiquetas de un movimiento ya insertado.
-- p: tipo, fecha, cuenta_id, cuenta_destino_id, monto, monto_destino, tasa,
--    categoria_id, divisiones [{categoria_id, monto}], interes, etiquetas [uuid]
create or replace function public._escribir_libro(p_espacio uuid, p_mov uuid, p jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_tipo text := p ->> 'tipo';
  v_fecha date := (p ->> 'fecha')::date;
  v_base text;
  c_origen public.cuentas;
  c_destino public.cuentas;
  v_monto numeric;
  v_destino numeric;
  v_interes numeric := 0;
  v_tasa_o numeric;
  v_tasa_d numeric;
  v_base_o numeric;
  v_base_d numeric;
  v_cat uuid;
  v_cat_tipo text;
  d jsonb;
  v_suma numeric := 0;
  v_parte numeric;
  e text;
begin
  select moneda_base into v_base from public.espacios where id = p_espacio;

  select * into c_origen from public.cuentas
  where espacio_id = p_espacio and id = (p ->> 'cuenta_id')::uuid;
  if c_origen.id is null then
    raise exception 'cuenta_invalida' using errcode = '22023';
  end if;
  if c_origen.archivada_en is not null and v_tipo <> 'apertura' then
    raise exception 'cuenta_archivada' using errcode = '22023';
  end if;

  v_monto := public._monto(p ->> 'monto', 'monto', v_tipo in ('ajuste', 'apertura'));

  -- Tasa de la cuenta de origen: la enviada para este movimiento o la vigente.
  if c_origen.moneda = v_base then
    v_tasa_o := 1;
  elsif p ? 'tasa' and nullif(p ->> 'tasa', '') is not null then
    if p ->> 'tasa' !~ '^\d{1,10}(\.\d{1,8})?$' or (p ->> 'tasa')::numeric <= 0 then
      raise exception 'tasa_invalida' using errcode = '22023';
    end if;
    v_tasa_o := (p ->> 'tasa')::numeric;
  else
    v_tasa_o := public.tasa_vigente(p_espacio, c_origen.moneda, v_fecha);
  end if;
  v_base_o := round(v_monto * v_tasa_o, 2);

  if v_tipo in ('transferencia', 'pago_deuda') then
    select * into c_destino from public.cuentas
    where espacio_id = p_espacio and id = (p ->> 'cuenta_destino_id')::uuid;
    if c_destino.id is null then
      raise exception 'cuenta_destino_invalida' using errcode = '22023';
    end if;
    if c_destino.id = c_origen.id then
      raise exception 'misma_cuenta' using errcode = '22023';
    end if;
    if c_destino.archivada_en is not null then
      raise exception 'cuenta_archivada' using errcode = '22023';
    end if;
    if v_tipo = 'pago_deuda' and not public.es_pasivo(c_destino.tipo) then
      raise exception 'destino_no_es_deuda' using errcode = '22023';
    end if;
    if v_tipo = 'pago_deuda' and nullif(p ->> 'interes', '') is not null then
      v_interes := btrim(p ->> 'interes')::numeric;
      if v_interes < 0 or v_interes >= v_monto then
        raise exception 'interes_invalido' using errcode = '22023';
      end if;
    end if;

    if c_destino.moneda = c_origen.moneda then
      v_destino := v_monto - v_interes;
      v_tasa_d := v_tasa_o;
      v_base_d := round(v_destino * v_tasa_d, 2);
    else
      -- Entre monedas, el importe que llega es obligatorio: es lo que dice el banco.
      v_destino := public._monto(p ->> 'monto_destino', 'monto_destino');
      if v_interes > 0 then
        raise exception 'interes_entre_monedas' using errcode = '22023';
      end if;
      v_tasa_d := round(v_base_o / v_destino, 8);
      v_base_d := v_base_o;
    end if;

    insert into public.partidas (espacio_id, movimiento_id, cuenta_id, importe, importe_base, tasa)
    values
      (p_espacio, p_mov, c_origen.id, -v_monto, -v_base_o, v_tasa_o),
      (p_espacio, p_mov, c_destino.id, v_destino, v_base_d, v_tasa_d);

    if v_interes > 0 then
      insert into public.movimiento_categorias (espacio_id, movimiento_id, categoria_id, importe_base)
      values (p_espacio, p_mov, public._categoria_sistema(p_espacio, 'intereses'),
              round(v_interes * v_tasa_o, 2));
    end if;
  else
    insert into public.partidas (espacio_id, movimiento_id, cuenta_id, importe, importe_base, tasa)
    values (
      p_espacio, p_mov, c_origen.id,
      case when v_tipo = 'gasto' then -v_monto else v_monto end,
      case when v_tipo = 'gasto' then -v_base_o else v_base_o end,
      v_tasa_o
    );

    if v_tipo in ('gasto', 'ingreso') then
      if jsonb_typeof(p -> 'divisiones') = 'array' and jsonb_array_length(p -> 'divisiones') > 0 then
        for d in select * from jsonb_array_elements(p -> 'divisiones') loop
          v_cat := (d ->> 'categoria_id')::uuid;
          v_parte := public._monto(d ->> 'monto', 'division');
          select tipo into v_cat_tipo from public.categorias
          where espacio_id = p_espacio and id = v_cat and archivada_en is null;
          if v_cat_tipo is distinct from v_tipo then
            raise exception 'categoria_invalida' using errcode = '22023';
          end if;
          insert into public.movimiento_categorias (espacio_id, movimiento_id, categoria_id, importe_base)
          values (p_espacio, p_mov, v_cat, round(v_parte * v_tasa_o, 2))
          on conflict (movimiento_id, categoria_id)
            do update set importe_base = movimiento_categorias.importe_base + excluded.importe_base;
          v_suma := v_suma + v_parte;
        end loop;
        if v_suma <> v_monto then
          raise exception 'division_no_cuadra' using errcode = '22023';
        end if;
        -- El redondeo a moneda base nunca deja un centavo suelto.
        update public.movimiento_categorias mc set importe_base = mc.importe_base + (
          v_base_o - (select sum(importe_base) from public.movimiento_categorias where movimiento_id = p_mov)
        )
        where mc.movimiento_id = p_mov and mc.categoria_id = (
          select categoria_id from public.movimiento_categorias
          where movimiento_id = p_mov order by importe_base desc, categoria_id limit 1
        );
      else
        v_cat := coalesce(
          nullif(p ->> 'categoria_id', '')::uuid,
          public._categoria_sistema(p_espacio, 'sin_categoria')
        );
        select tipo into v_cat_tipo from public.categorias
        where espacio_id = p_espacio and id = v_cat and archivada_en is null;
        if v_cat_tipo is null then
          raise exception 'categoria_invalida' using errcode = '22023';
        end if;
        -- "Sin categoría" sirve para gastos e ingresos.
        if v_cat_tipo <> v_tipo and v_cat <> public._categoria_sistema(p_espacio, 'sin_categoria') then
          raise exception 'categoria_invalida' using errcode = '22023';
        end if;
        insert into public.movimiento_categorias (espacio_id, movimiento_id, categoria_id, importe_base)
        values (p_espacio, p_mov, v_cat, v_base_o);
      end if;
    end if;
  end if;

  if jsonb_typeof(p -> 'etiquetas') = 'array' then
    for e in select * from jsonb_array_elements_text(p -> 'etiquetas') loop
      insert into public.movimiento_etiquetas (espacio_id, movimiento_id, etiqueta_id)
      values (p_espacio, p_mov, e::uuid)
      on conflict do nothing;
    end loop;
  end if;
end;
$$;
revoke execute on function public._escribir_libro(uuid, uuid, jsonb) from public, anon, authenticated;

create or replace function public._validar_fecha(p_espacio uuid, p_fecha date) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if p_fecha is null then
    raise exception 'fecha_requerida' using errcode = '22023';
  end if;
  if p_fecha > public.hoy_espacio(p_espacio) + 366 or p_fecha < date '1990-01-01' then
    raise exception 'fecha_fuera_de_rango' using errcode = '22023';
  end if;
  if public.periodo_cerrado(p_espacio, p_fecha) then
    raise exception 'periodo_cerrado' using errcode = '22023';
  end if;
end;
$$;
revoke execute on function public._validar_fecha(uuid, date) from public, anon, authenticated;

create table public.bitacora (
  id bigint generated always as identity primary key,
  espacio_id uuid not null references public.espacios on delete cascade,
  usuario_id uuid references auth.users on delete set null,
  accion text not null,
  entidad text not null,
  entidad_id uuid,
  detalle jsonb not null default '{}',
  creado_en timestamptz not null default now()
);
create index bitacora_espacio on public.bitacora (espacio_id, creado_en desc);
alter table public.bitacora enable row level security;
create policy miembros_leen on public.bitacora for select to authenticated
  using (espacio_id in (select public.mis_espacios()));
revoke all on public.bitacora from anon, authenticated;
grant select on public.bitacora to authenticated;

create or replace function public._anotar(p_espacio uuid, p_accion text, p_entidad text,
  p_id uuid, p_detalle jsonb default '{}') returns void
language sql security definer set search_path = public as $$
  insert into public.bitacora (espacio_id, usuario_id, accion, entidad, entidad_id, detalle)
  values (p_espacio, auth.uid(), p_accion, p_entidad, p_id, p_detalle);
$$;
revoke execute on function public._anotar(uuid, text, text, uuid, jsonb) from public, anon, authenticated;

-- ------------------------------------------------------------------ registrar

-- Registra un movimiento. Devuelve su id. Repetir la misma solicitud_id devuelve el mismo id.
create or replace function public.registrar_movimiento(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_espacio uuid := (p ->> 'espacio_id')::uuid;
  v_uid uuid := public.exigir_miembro(v_espacio);
  v_solicitud uuid := coalesce(nullif(p ->> 'solicitud_id', '')::uuid, gen_random_uuid());
  v_tipo text := p ->> 'tipo';
  v_fecha date := coalesce(nullif(p ->> 'fecha', '')::date, public.hoy_espacio(v_espacio));
  v_id uuid;
  v_p jsonb;
begin
  select id into v_id from public.movimientos
  where espacio_id = v_espacio and solicitud_id = v_solicitud;
  if v_id is not null then
    return v_id;
  end if;

  if v_tipo is null or v_tipo not in ('gasto', 'ingreso', 'transferencia', 'pago_deuda', 'ajuste') then
    raise exception 'tipo_invalido' using errcode = '22023';
  end if;
  perform public._validar_fecha(v_espacio, v_fecha);

  insert into public.movimientos (
    espacio_id, tipo, fecha, descripcion, comercio, nota, estado, solicitud_id, creado_por
  ) values (
    v_espacio, v_tipo, v_fecha,
    nullif(left(btrim(coalesce(p ->> 'descripcion', '')), 80), ''),
    nullif(left(btrim(coalesce(p ->> 'comercio', '')), 60), ''),
    nullif(left(btrim(coalesce(p ->> 'nota', '')), 500), ''),
    'confirmado', v_solicitud, v_uid
  )
  on conflict (espacio_id, solicitud_id) do nothing
  returning id into v_id;

  if v_id is null then
    -- Otra petición con la misma solicitud ganó la carrera.
    select id into v_id from public.movimientos
    where espacio_id = v_espacio and solicitud_id = v_solicitud;
    return v_id;
  end if;

  v_p := p || jsonb_build_object('fecha', v_fecha);
  perform public._escribir_libro(v_espacio, v_id, v_p);
  return v_id;
end;
$$;
revoke execute on function public.registrar_movimiento(jsonb) from public, anon;
grant execute on function public.registrar_movimiento(jsonb) to authenticated;

-- Reemplaza el contenido de un movimiento (mismo id). El tipo se puede cambiar
-- salvo en aperturas, que solo cambian de monto.
create or replace function public.editar_movimiento(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  m public.movimientos;
  v_fecha date;
  v_tipo text;
begin
  select * into m from public.movimientos where id = p_id;
  if m.id is null then
    raise exception 'movimiento_no_encontrado' using errcode = '22023';
  end if;
  perform public.exigir_miembro(m.espacio_id);
  if m.borrado_en is not null then
    raise exception 'movimiento_borrado' using errcode = '22023';
  end if;
  if public.periodo_cerrado(m.espacio_id, m.fecha) then
    raise exception 'periodo_cerrado' using errcode = '22023';
  end if;
  v_fecha := coalesce(nullif(p ->> 'fecha', '')::date, m.fecha);
  v_tipo := coalesce(nullif(p ->> 'tipo', ''), m.tipo);
  if m.tipo = 'apertura' and v_tipo <> 'apertura' then
    raise exception 'tipo_invalido' using errcode = '22023';
  end if;
  if m.tipo <> 'apertura' and v_tipo not in ('gasto', 'ingreso', 'transferencia', 'pago_deuda', 'ajuste') then
    raise exception 'tipo_invalido' using errcode = '22023';
  end if;
  perform public._validar_fecha(m.espacio_id, v_fecha);

  update public.movimientos set
    tipo = v_tipo,
    fecha = v_fecha,
    descripcion = case when p ? 'descripcion'
      then nullif(left(btrim(coalesce(p ->> 'descripcion', '')), 80), '') else descripcion end,
    comercio = case when p ? 'comercio'
      then nullif(left(btrim(coalesce(p ->> 'comercio', '')), 60), '') else comercio end,
    nota = case when p ? 'nota'
      then nullif(left(btrim(coalesce(p ->> 'nota', '')), 500), '') else nota end
  where id = p_id;

  delete from public.partidas where movimiento_id = p_id;
  delete from public.movimiento_categorias where movimiento_id = p_id;
  delete from public.movimiento_etiquetas where movimiento_id = p_id;
  perform public._escribir_libro(m.espacio_id, p_id, p || jsonb_build_object('tipo', v_tipo, 'fecha', v_fecha));
  perform public._anotar(m.espacio_id, 'editar', 'movimiento', p_id);
end;
$$;
revoke execute on function public.editar_movimiento(uuid, jsonb) from public, anon;
grant execute on function public.editar_movimiento(uuid, jsonb) to authenticated;

-- A la papelera (30 días) y de vuelta.
create or replace function public.borrar_movimiento(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m public.movimientos;
begin
  select * into m from public.movimientos where id = p_id;
  if m.id is null then
    raise exception 'movimiento_no_encontrado' using errcode = '22023';
  end if;
  perform public.exigir_miembro(m.espacio_id);
  if m.tipo = 'apertura' then
    raise exception 'apertura_no_se_borra' using errcode = '22023';
  end if;
  if public.periodo_cerrado(m.espacio_id, m.fecha) then
    raise exception 'periodo_cerrado' using errcode = '22023';
  end if;
  update public.movimientos set borrado_en = now() where id = p_id and borrado_en is null;
  perform public._anotar(m.espacio_id, 'borrar', 'movimiento', p_id);
end;
$$;
revoke execute on function public.borrar_movimiento(uuid) from public, anon;
grant execute on function public.borrar_movimiento(uuid) to authenticated;

create or replace function public.restaurar_movimiento(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m public.movimientos;
begin
  select * into m from public.movimientos where id = p_id;
  if m.id is null then
    raise exception 'movimiento_no_encontrado' using errcode = '22023';
  end if;
  perform public.exigir_miembro(m.espacio_id);
  if public.periodo_cerrado(m.espacio_id, m.fecha) then
    raise exception 'periodo_cerrado' using errcode = '22023';
  end if;
  update public.movimientos set borrado_en = null where id = p_id;
  perform public._anotar(m.espacio_id, 'restaurar', 'movimiento', p_id);
end;
$$;
revoke execute on function public.restaurar_movimiento(uuid) from public, anon;
grant execute on function public.restaurar_movimiento(uuid) to authenticated;

-- Confirma un movimiento que llegó "por confirmar", con cambios opcionales de monto o fecha.
create or replace function public.confirmar_movimiento(p_id uuid, p jsonb default '{}') returns void
language plpgsql security definer set search_path = public as $$
declare
  m public.movimientos;
  r public.recurrentes;
  v jsonb;
begin
  select * into m from public.movimientos where id = p_id;
  if m.id is null or m.borrado_en is not null then
    raise exception 'movimiento_no_encontrado' using errcode = '22023';
  end if;
  perform public.exigir_miembro(m.espacio_id);
  if m.estado = 'confirmado' then
    return;
  end if;
  if p ? 'monto' or p ? 'fecha' or p ? 'cuenta_id' then
    select * into r from public.recurrentes where id = m.recurrente_id;
    v := jsonb_build_object(
      'tipo', m.tipo,
      'cuenta_id', coalesce(p ->> 'cuenta_id', (select cuenta_id::text from public.partidas
         where movimiento_id = p_id order by importe asc limit 1)),
      'cuenta_destino_id', (select cuenta_id::text from public.partidas
         where movimiento_id = p_id and importe > 0 and m.tipo in ('transferencia', 'pago_deuda') limit 1),
      'monto', coalesce(p ->> 'monto', (select abs(importe)::text from public.partidas
         where movimiento_id = p_id order by importe asc limit 1)),
      'categoria_id', (select categoria_id::text from public.movimiento_categorias
         where movimiento_id = p_id limit 1),
      'fecha', coalesce(p ->> 'fecha', m.fecha::text)
    );
    perform public.editar_movimiento(p_id, v);
  end if;
  update public.movimientos set estado = 'confirmado' where id = p_id;
end;
$$;
revoke execute on function public.confirmar_movimiento(uuid, jsonb) from public, anon;
grant execute on function public.confirmar_movimiento(uuid, jsonb) to authenticated;

-- ------------------------------------------------------------------ cuentas

-- Crea una cuenta con su saldo de hoy como movimiento de apertura.
-- p: espacio_id, nombre, tipo, moneda, institucion_id, saldo (texto, puede ser negativo
--    para deudas: también se acepta positivo y se guarda como lo que se debe),
--    principal, disponible y los campos del tipo (limite_credito, dia_corte, ...).
create or replace function public.crear_cuenta(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_espacio uuid := (p ->> 'espacio_id')::uuid;
  v_uid uuid := public.exigir_miembro(v_espacio);
  v_tipo text := p ->> 'tipo';
  v_id uuid;
  v_saldo numeric;
  v_mov uuid;
  v_hoy date := public.hoy_espacio(v_espacio);
  v_principal boolean := coalesce((p ->> 'principal')::boolean, false);
begin
  if v_tipo is null then
    raise exception 'tipo_invalido' using errcode = '22023';
  end if;
  if v_principal then
    update public.cuentas set principal = false where espacio_id = v_espacio and principal;
  end if;

  insert into public.cuentas (
    espacio_id, nombre, tipo, moneda, institucion_id, principal, disponible, orden,
    limite_credito, dia_corte, dia_pago, pago_minimo_pct, tasa_anual, monto_original,
    plazo_meses, cuota, fecha_inicio, informal, redito_pct, fecha_vencimiento,
    retencion_pct, prestamo_id, nota
  ) values (
    v_espacio,
    btrim(p ->> 'nombre'),
    v_tipo,
    coalesce(nullif(p ->> 'moneda', ''), (select moneda_base from public.espacios where id = v_espacio)),
    nullif(p ->> 'institucion_id', ''),
    v_principal,
    coalesce((p ->> 'disponible')::boolean, v_tipo in ('efectivo', 'banco')),
    coalesce((p ->> 'orden')::smallint, 100),
    nullif(p ->> 'limite_credito', '')::numeric,
    nullif(p ->> 'dia_corte', '')::smallint,
    nullif(p ->> 'dia_pago', '')::smallint,
    coalesce(nullif(p ->> 'pago_minimo_pct', '')::numeric, case when v_tipo = 'tarjeta' then 5 end),
    nullif(p ->> 'tasa_anual', '')::numeric,
    nullif(p ->> 'monto_original', '')::numeric,
    nullif(p ->> 'plazo_meses', '')::smallint,
    nullif(p ->> 'cuota', '')::numeric,
    nullif(p ->> 'fecha_inicio', '')::date,
    coalesce((p ->> 'informal')::boolean, false),
    nullif(p ->> 'redito_pct', '')::numeric,
    nullif(p ->> 'fecha_vencimiento', '')::date,
    coalesce(nullif(p ->> 'retencion_pct', '')::numeric, case when v_tipo = 'certificado' then 10 end),
    nullif(p ->> 'prestamo_id', '')::uuid,
    nullif(btrim(coalesce(p ->> 'nota', '')), '')
  ) returning id into v_id;

  if nullif(btrim(coalesce(p ->> 'saldo', '')), '') is not null
     and btrim(p ->> 'saldo') !~ '^-?0+(\.0+)?$' then
    v_saldo := public._monto(p ->> 'saldo', 'saldo', true);
    -- En una deuda, la persona escribe lo que debe; el libro lo guarda en negativo.
    if public.es_pasivo(v_tipo) then
      v_saldo := -abs(v_saldo);
    end if;
    insert into public.movimientos (espacio_id, tipo, fecha, descripcion, solicitud_id, creado_por)
    values (v_espacio, 'apertura', coalesce(nullif(p ->> 'fecha_saldo', '')::date, v_hoy),
            'Saldo inicial', gen_random_uuid(), v_uid)
    returning id into v_mov;
    perform public._escribir_libro(v_espacio, v_mov, jsonb_build_object(
      'tipo', 'apertura', 'fecha', coalesce(nullif(p ->> 'fecha_saldo', ''), v_hoy::text),
      'cuenta_id', v_id, 'monto', v_saldo::text, 'tasa', p ->> 'tasa'
    ));
  end if;

  perform public._anotar(v_espacio, 'crear', 'cuenta', v_id);
  return v_id;
end;
$$;
revoke execute on function public.crear_cuenta(jsonb) from public, anon;
grant execute on function public.crear_cuenta(jsonb) to authenticated;

create or replace function public.saldo_cuenta(p_cuenta uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(pa.importe), 0)
  from public.partidas pa
  join public.movimientos m on m.id = pa.movimiento_id
  where pa.cuenta_id = p_cuenta and m.estado = 'confirmado' and m.borrado_en is null;
$$;
revoke execute on function public.saldo_cuenta(uuid) from public, anon, authenticated;

-- Archiva una cuenta. Si tiene saldo, se mueve a otra cuenta (o se ajusta a cero si se
-- indica "sin destino", con un ajuste visible en el historial).
create or replace function public.archivar_cuenta(p_cuenta uuid, p_destino uuid default null,
  p_ajustar boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare
  c public.cuentas;
  v_saldo numeric;
  v_hoy date;
  v_mov uuid;
begin
  select * into c from public.cuentas where id = p_cuenta;
  if c.id is null then
    raise exception 'cuenta_invalida' using errcode = '22023';
  end if;
  perform public.exigir_miembro(c.espacio_id);
  if c.archivada_en is not null then
    return;
  end if;
  v_saldo := public.saldo_cuenta(p_cuenta);
  v_hoy := public.hoy_espacio(c.espacio_id);
  if v_saldo <> 0 then
    if p_destino is not null then
      perform public.registrar_movimiento(jsonb_build_object(
        'espacio_id', c.espacio_id,
        'tipo', 'transferencia',
        'fecha', v_hoy,
        'descripcion', 'Saldo de ' || c.nombre,
        'cuenta_id', case when v_saldo > 0 then p_cuenta else p_destino end,
        'cuenta_destino_id', case when v_saldo > 0 then p_destino else p_cuenta end,
        'monto', abs(v_saldo)::text
      ));
    elsif p_ajustar then
      perform public.registrar_movimiento(jsonb_build_object(
        'espacio_id', c.espacio_id,
        'tipo', 'ajuste',
        'fecha', v_hoy,
        'descripcion', 'Cierre de ' || c.nombre,
        'cuenta_id', p_cuenta,
        'monto', (-v_saldo)::text
      ));
    else
      raise exception 'cuenta_con_saldo' using errcode = '22023';
    end if;
  end if;
  update public.cuentas set archivada_en = now(), principal = false where id = p_cuenta;
  perform public._anotar(c.espacio_id, 'archivar', 'cuenta', p_cuenta);
end;
$$;
revoke execute on function public.archivar_cuenta(uuid, uuid, boolean) from public, anon;
grant execute on function public.archivar_cuenta(uuid, uuid, boolean) to authenticated;

create or replace function public.elegir_principal(p_cuenta uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  c public.cuentas;
begin
  select * into c from public.cuentas where id = p_cuenta and archivada_en is null;
  if c.id is null then
    raise exception 'cuenta_invalida' using errcode = '22023';
  end if;
  perform public.exigir_miembro(c.espacio_id);
  update public.cuentas set principal = false where espacio_id = c.espacio_id and principal;
  update public.cuentas set principal = true where id = p_cuenta;
end;
$$;
revoke execute on function public.elegir_principal(uuid) from public, anon;
grant execute on function public.elegir_principal(uuid) to authenticated;
