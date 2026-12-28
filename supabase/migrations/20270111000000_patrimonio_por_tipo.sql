-- Patrimonio decía "Lo que debes" con un total distinto al de la lista de deudas: sumaba
-- también una cuenta de efectivo en negativo. Ahora lo que debes son solo las deudas.
create or replace function public.indicadores(p_espacio uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  hoy date;
  ini3 date;
  r jsonb;
begin
  perform public.exigir_miembro(p_espacio);
  hoy := public.hoy_espacio(p_espacio);
  ini3 := (date_trunc('month', hoy) - interval '3 months')::date;
  with t as (
    select c.tipo, sum(x.importe_base) as total, count(distinct date_trunc('month', m.fecha)) as meses
    from public.movimiento_categorias x
    join public.movimientos m on m.id = x.movimiento_id
    join public.categorias c on c.id = x.categoria_id
    where x.espacio_id = p_espacio and m.estado = 'confirmado' and m.borrado_en is null
      and m.fecha >= ini3 and m.fecha < date_trunc('month', hoy)
      and m.tipo in ('gasto', 'ingreso', 'pago_deuda')
    group by c.tipo
  ),
  s as (select * from public.saldos(p_espacio) where not archivada)
  select jsonb_build_object(
    'meses_con_datos', (select count(distinct date_trunc('month', fecha)) from public.movimientos
       where espacio_id = p_espacio and tipo <> 'apertura' and borrado_en is null),
    -- Promedio de los meses cerrados con datos (hasta tres): con un solo mes no se divide entre tres.
    'ingreso_promedio', round(coalesce((select total from t where tipo = 'ingreso'), 0)
       / greatest((select max(meses) from t), 1), 2)::text,
    'gasto_promedio', round(coalesce((select total from t where tipo = 'gasto'), 0)
       / greatest((select max(meses) from t), 1), 2)::text,
    'liquido', coalesce((select sum(valor_base) from s where tipo in ('efectivo', 'banco', 'ahorro')), 0)::text,
    'deuda_total', coalesce((select -sum(valor_base) from s where tipo in ('tarjeta', 'prestamo', 'otra_deuda') and valor_base < 0), 0)::text,
    'cuotas_mensuales', coalesce((select sum(cuota) from public.cuentas where espacio_id = p_espacio
       and tipo = 'prestamo' and archivada_en is null and cuota is not null), 0)::text,
    'credito_usado', coalesce((select -sum(s.valor_base) from s where tipo = 'tarjeta' and valor_base < 0), 0)::text,
    'credito_limite', coalesce((select sum(c.limite_credito) from public.cuentas c
       where c.espacio_id = p_espacio and c.tipo = 'tarjeta' and c.archivada_en is null), 0)::text,
    'fondo_emergencia', coalesce((select sum(public.apartado_meta(m.id)) from public.metas m
       where m.espacio_id = p_espacio and m.tipo = 'emergencia' and m.archivada_en is null), 0)::text,
    -- Lo que debes son solo las deudas (tarjetas, préstamos y otras deudas en contra), igual
    -- que la lista de deudas. Una cuenta para gastar en negativo resta de lo que tienes.
    'activos', coalesce((select sum(valor_base) from s
       where not (tipo in ('tarjeta', 'prestamo', 'otra_deuda') and valor_base < 0)), 0)::text,
    'pasivos', coalesce((select -sum(valor_base) from s
       where tipo in ('tarjeta', 'prestamo', 'otra_deuda') and valor_base < 0), 0)::text
  ) into r;
  return r;
end;
$$;
revoke execute on function public.indicadores(uuid) from public, anon;
grant execute on function public.indicadores(uuid) to authenticated;
