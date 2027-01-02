-- Un SAN que ya va por la mitad se anota como está: las rondas que pasaron, mis cuotas pagadas y si
-- ya recibí. Nada de eso mueve dinero de hoy: queda en el saldo inicial del SAN.

alter table public.sanes add column extra_cobrada_en date;
comment on column public.sanes.extra_cobrada_en is
  'Si organizo yo y ya había cobrado mi ronda antes de anotar el SAN aquí.';

create or replace function public._extra_san_cobrada(s public.sanes) returns boolean
language sql stable security definer set search_path = public as $$
  select s.extra_cobrada_en is not null or exists (select 1 from public.movimientos
    where id = s.extra_movimiento_id and espacio_id = s.espacio_id and borrado_en is null);
$$;

-- p: lo de antes y, si ya empezó, van (rondas que pasaron), pagadas (cuotas mías ya pagadas),
-- recibido (ya recibí mi turno) y cobrada (ya cobré mi ronda por organizar).
create or replace function public.crear_san(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_espacio uuid := (p ->> 'espacio_id')::uuid;
  v_hoy date;
  v_cuenta uuid;
  v_san public.sanes;
  v_extra int;
  v_van int;
  v_pagadas int;
  v_ahorro int := 0;
  v_recibido boolean;
  n text;
  i int := 0;
  r int;
begin
  perform public.exigir_miembro(v_espacio);
  perform public._monto(p ->> 'cuota', 'cuota');
  v_hoy := public.hoy_espacio(v_espacio);

  v_san.participantes := (p ->> 'participantes')::smallint;
  v_san.mi_turno := nullif(p ->> 'mi_turno', '')::smallint;
  v_san.organizo := coalesce((p ->> 'organizo')::boolean, false);
  v_san.ronda_extra := nullif(p ->> 'ronda_extra', '');
  v_extra := public._ronda_extra_san(v_san);
  v_van := least(greatest(coalesce((p ->> 'van')::int, 0), 0), public._rondas_san(v_san));
  v_pagadas := case when v_san.mi_turno is null then 0
    else greatest(coalesce((p ->> 'pagadas')::int, 0), 0) end;
  v_recibido := v_san.mi_turno is not null and coalesce((p ->> 'recibido')::boolean, false);

  -- Lo que llevo ahorrado: mis cuotas pagadas, sin la que se queda quien organiza.
  select count(*) filter (where x.ronda is distinct from v_extra) into v_ahorro
  from (
    select g as ronda from generate_series(1, public._rondas_san(v_san)) g
    where not (v_san.organizo and g is not distinct from v_extra)
    order by g limit v_pagadas
  ) x;

  v_cuenta := public.crear_cuenta(jsonb_build_object(
    'espacio_id', v_espacio, 'nombre', public._nombre_san(p ->> 'nombre'), 'tipo', 'san',
    'disponible', false,
    'saldo', ((p ->> 'cuota')::numeric
      * (v_ahorro - case when v_recibido then v_san.participantes else 0 end))::text
  ));
  insert into public.sanes (espacio_id, nombre, cuota, frecuencia, fecha_inicio, participantes,
    mi_turno, organizo, ronda_extra, cuenta_id, recibido_en, extra_cobrada_en)
  values (v_espacio, btrim(p ->> 'nombre'), (p ->> 'cuota')::numeric, p ->> 'frecuencia',
    (p ->> 'fecha_inicio')::date, v_san.participantes, v_san.mi_turno, v_san.organizo,
    v_san.ronda_extra, v_cuenta,
    case when v_recibido then least(v_hoy, public.sumar_periodo(
      (p ->> 'fecha_inicio')::date, p ->> 'frecuencia', public._mi_ronda_san(v_san) - 1)) end,
    case when v_san.organizo and v_extra is not null and coalesce((p ->> 'cobrada')::boolean, false)
      then least(v_hoy, public.sumar_periodo(
        (p ->> 'fecha_inicio')::date, p ->> 'frecuencia', v_extra - 1)) end)
  returning * into v_san;

  if jsonb_typeof(p -> 'nombres') = 'array' then
    for n in select * from jsonb_array_elements_text(p -> 'nombres') loop
      i := i + 1;
      exit when i > v_san.participantes;
      if nullif(btrim(n), '') is not null then
        insert into public.san_participantes (espacio_id, san_id, turno, nombre)
        values (v_espacio, v_san.id, i, left(btrim(n), 40));
      end if;
    end loop;
  end if;

  -- Las cuotas de antes quedan marcadas: las mías, y las de los demás hasta la ronda en que van.
  insert into public.san_pagos (espacio_id, san_id, ronda, turno, pagado_en)
  select v_espacio, v_san.id, x.ronda, v_san.mi_turno, least(v_hoy, public.sumar_periodo(
    v_san.fecha_inicio, v_san.frecuencia, x.ronda - 1))
  from (
    select g as ronda from generate_series(1, public._rondas_san(v_san)) g
    where not (v_san.organizo and g is not distinct from v_extra)
    order by g limit v_pagadas
  ) x;
  for r in 1..v_van loop
    insert into public.san_pagos (espacio_id, san_id, ronda, turno, pagado_en)
    select v_espacio, v_san.id, r, g, least(v_hoy, public.sumar_periodo(
      v_san.fecha_inicio, v_san.frecuencia, r - 1))
    from generate_series(1, v_san.participantes) g
    where g is distinct from v_san.mi_turno::int;
  end loop;
  return v_san.id;
end;
$$;
revoke execute on function public.crear_san(jsonb) from public, anon;
grant execute on function public.crear_san(jsonb) to authenticated;

-- Una cuota de antes de anotar el SAN aquí no salió de ninguna cuenta: no hay a dónde devolverla.
create or replace function public.anular_cuota_san(p_san uuid, p_ronda smallint) returns void
language plpgsql security definer set search_path = public as $$
declare
  s public.sanes;
  v_mov uuid;
begin
  select * into s from public.sanes where id = p_san;
  if s.id is null then
    raise exception 'san_invalido' using errcode = '22023';
  end if;
  perform public.exigir_miembro(s.espacio_id);
  if s.mi_turno is null then
    raise exception 'san_sin_turno' using errcode = '22023';
  end if;
  select movimiento_id into v_mov from public.san_pagos
  where san_id = p_san and ronda = p_ronda and turno = s.mi_turno;
  if not found then
    raise exception 'cuota_no_pagada' using errcode = '22023';
  end if;
  if v_mov is null then
    raise exception 'cuota_de_antes' using errcode = '22023';
  end if;
  -- Borrar el movimiento ya desmarca la cuota, y así restaurarlo la vuelve a marcar.
  perform public.borrar_movimiento(v_mov);
  delete from public.san_pagos where san_id = p_san and ronda = p_ronda and turno = s.mi_turno;
end;
$$;
