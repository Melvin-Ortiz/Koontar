-- Anular mi cuota de SAN pagada por error: el pago deja de contar en la ronda y su
-- transferencia va a la papelera (30 días), así el saldo vuelve a como estaba.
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
  delete from public.san_pagos
  where san_id = p_san and ronda = p_ronda and turno = s.mi_turno
  returning movimiento_id into v_mov;
  if not found then
    raise exception 'cuota_no_pagada' using errcode = '22023';
  end if;
  if v_mov is not null then
    perform public.borrar_movimiento(v_mov);
  end if;
end;
$$;
revoke execute on function public.anular_cuota_san(uuid, smallint) from public, anon;
grant execute on function public.anular_cuota_san(uuid, smallint) to authenticated;
