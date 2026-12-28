-- Una tarjeta agregada después de su último corte decía "Ya pagaste lo del último corte"
-- aunque se debiera todo. Ahora avisa que su primer corte en Koontar está por llegar.
create or replace function public.estado_tarjeta(p_cuenta uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  c public.cuentas;
  hoy date;
  ult_corte date;
  prox_corte date;
  limite_pago date;
  saldo_actual numeric;
  saldo_corte numeric;
  pagos_desde_corte numeric;
  pago_total numeric;
  minimo numeric;
  hay_antes boolean;
begin
  select * into c from public.cuentas where id = p_cuenta;
  if c.id is null or c.tipo <> 'tarjeta' then
    raise exception 'cuenta_invalida' using errcode = '22023';
  end if;
  perform public.exigir_miembro(c.espacio_id);
  hoy := public.hoy_espacio(c.espacio_id);
  saldo_actual := public.saldo_cuenta(p_cuenta);
  if c.dia_corte is null then
    return jsonb_build_object('saldo', saldo_actual::text, 'deuda', greatest(-saldo_actual, 0)::text,
      'limite', c.limite_credito::text, 'configurada', false);
  end if;
  ult_corte := public._dia_del_mes(hoy, c.dia_corte);
  if ult_corte > hoy then
    ult_corte := public._dia_del_mes((hoy - interval '1 month')::date, c.dia_corte);
  end if;
  prox_corte := public._dia_del_mes((ult_corte + interval '1 month')::date, c.dia_corte);
  if c.dia_pago is not null then
    limite_pago := public._dia_del_mes(ult_corte, c.dia_pago);
    if limite_pago <= ult_corte then
      limite_pago := public._dia_del_mes((ult_corte + interval '1 month')::date, c.dia_pago);
    end if;
  end if;
  select coalesce(sum(pa.importe), 0) into saldo_corte
  from public.partidas pa join public.movimientos m on m.id = pa.movimiento_id
  where pa.cuenta_id = p_cuenta and m.estado = 'confirmado' and m.borrado_en is null
    and m.fecha <= ult_corte;
  select coalesce(sum(pa.importe), 0) into pagos_desde_corte
  from public.partidas pa join public.movimientos m on m.id = pa.movimiento_id
  where pa.cuenta_id = p_cuenta and m.estado = 'confirmado' and m.borrado_en is null
    and m.fecha > ult_corte and pa.importe > 0;
  select exists (
    select 1 from public.partidas pa join public.movimientos m on m.id = pa.movimiento_id
    where pa.cuenta_id = p_cuenta and m.estado = 'confirmado' and m.borrado_en is null
      and m.fecha <= ult_corte
  ) into hay_antes;
  -- Pago para no generar intereses: la deuda al corte menos lo ya pagado desde entonces.
  pago_total := greatest(-saldo_corte - pagos_desde_corte, 0);
  minimo := least(pago_total, round(greatest(-saldo_corte, 0) * coalesce(c.pago_minimo_pct, 5) / 100, 2));
  return jsonb_build_object(
    'configurada', true,
    'saldo', saldo_actual::text,
    'deuda', greatest(-saldo_actual, 0)::text,
    'limite', c.limite_credito::text,
    'disponible', case when c.limite_credito is not null
      then greatest(c.limite_credito + saldo_actual, 0)::text end,
    'ultimo_corte', ult_corte,
    'proximo_corte', prox_corte,
    'fecha_limite', limite_pago,
    'deuda_al_corte', greatest(-saldo_corte, 0)::text,
    'pago_sin_intereses', pago_total::text,
    'pago_minimo', minimo::text,
    'tasa_anual', c.tasa_anual::text,
    -- La tarjeta se agregó después del último corte: Koontar todavía no sabe cuánto quedó
    -- al corte, así que no puede decir cuánto pagar ni dar por pagado ese corte.
    'sin_corte', not hay_antes and saldo_actual < 0
  );
end;
$$;
revoke execute on function public.estado_tarjeta(uuid) from public, anon;
grant execute on function public.estado_tarjeta(uuid) to authenticated, service_role;
