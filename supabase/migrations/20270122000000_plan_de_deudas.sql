-- Koontar · El plan para salir de deudas que la persona decide seguir.
--
-- Antes vivía en cada equipo: lo elegido en el teléfono no se veía en la computadora, y las metas
-- no sabían que parte del dinero del mes ya estaba comprometido. Uno por espacio. Aquí solo va la
-- decisión (con qué monto extra o para qué fecha); los pagos y la fecha se calculan siempre con lo
-- que se debe hoy.

create table public.planes_deudas (
  espacio_id uuid primary key references public.espacios on delete cascade,
  estrategia text not null default 'avalancha' check (estrategia in ('avalancha', 'bola_de_nieve')),
  -- Una de las dos: un extra fijo cada mes, o la fecha para quedar libre.
  extra numeric(18, 2) check (extra >= 0),
  fecha date,
  creado_en timestamptz not null default now(),
  constraint plan_con_extra_o_fecha check ((extra is null) <> (fecha is null))
);
comment on table public.planes_deudas is
  'El plan de deudas que se sigue: estrategia y, o un extra mensual, o la fecha para quedar libre.';

alter table public.planes_deudas enable row level security;
create policy miembros_leen on public.planes_deudas for select to authenticated
  using (espacio_id in (select public.mis_espacios()));
create policy miembros_insertan on public.planes_deudas for insert to authenticated
  with check (espacio_id in (select public.mis_espacios()));
create policy miembros_editan on public.planes_deudas for update to authenticated
  using (espacio_id in (select public.mis_espacios()))
  with check (espacio_id in (select public.mis_espacios()));
create policy miembros_borran on public.planes_deudas for delete to authenticated
  using (espacio_id in (select public.mis_espacios()));
revoke all on public.planes_deudas from anon, authenticated;
grant select, insert, update, delete on public.planes_deudas to authenticated;

-- "Descargar todos mis datos" también lo lleva.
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
    'preferencias_avisos', (select coalesce(jsonb_agg(to_jsonb(p) - 'usuario_id'), '[]') from public.preferencias_avisos p where p.usuario_id = v_uid),
    -- Los equipos sin su identificador: con él se les podría escribir.
    'dispositivos', (select coalesce(jsonb_agg(jsonb_build_object('plataforma', d.plataforma, 'actualizado_en', d.actualizado_en)), '[]')
      from public.dispositivos d where d.usuario_id = v_uid),
    'espacios', (select coalesce(jsonb_agg(jsonb_build_object(
      'espacio', to_jsonb(e),
      'cuentas', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from public.cuentas c where c.espacio_id = e.id),
      'categorias', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from public.categorias c where c.espacio_id = e.id),
      'movimientos', (select coalesce(jsonb_agg(to_jsonb(m) || jsonb_build_object(
          'partidas', (select jsonb_agg(to_jsonb(pa) - 'espacio_id') from public.partidas pa where pa.movimiento_id = m.id),
          'categorias', (select jsonb_agg(to_jsonb(x) - 'espacio_id') from public.movimiento_categorias x where x.movimiento_id = m.id),
          'etiquetas', (select jsonb_agg(x.etiqueta_id) from public.movimiento_etiquetas x where x.movimiento_id = m.id)
        )), '[]') from public.movimientos m where m.espacio_id = e.id),
      'importaciones', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.importaciones t where t.espacio_id = e.id),
      'facturas', (select coalesce(jsonb_agg(to_jsonb(t) - 'espacio_id'), '[]') from public.facturas t where t.espacio_id = e.id),
      'cortes_tarjeta', (select coalesce(jsonb_agg(to_jsonb(t) - 'espacio_id'), '[]') from public.cortes_tarjeta t where t.espacio_id = e.id),
      'numeros_cuenta', (select coalesce(jsonb_agg(to_jsonb(t) - 'espacio_id'), '[]') from public.numeros_cuenta t where t.espacio_id = e.id),
      'cobros_ignorados', (select coalesce(jsonb_agg(t.clave), '[]') from public.cobros_ignorados t where t.espacio_id = e.id),
      'correos_banco', (select coalesce(jsonb_agg(to_jsonb(t) - 'espacio_id'), '[]') from public.correos_banco t where t.espacio_id = e.id),
      'tasas_cambio', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.tasas_cambio t where t.espacio_id = e.id),
      'presupuestos', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.presupuestos t where t.espacio_id = e.id),
      'planes', (select coalesce(jsonb_agg(to_jsonb(t) - 'espacio_id'), '[]') from public.planes t where t.espacio_id = e.id),
      'planes_deudas', (select to_jsonb(t) - 'espacio_id' from public.planes_deudas t where t.espacio_id = e.id),
      'favoritos', (select coalesce(jsonb_agg(to_jsonb(t) - 'espacio_id'), '[]') from public.favoritos t where t.espacio_id = e.id),
      'viajes', (select coalesce(jsonb_agg(to_jsonb(t) - 'espacio_id'), '[]') from public.viajes t where t.espacio_id = e.id),
      'metas', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.metas t where t.espacio_id = e.id),
      'aportes', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.meta_aportes t where t.espacio_id = e.id),
      'sanes', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.sanes t where t.espacio_id = e.id),
      'san_participantes', (select coalesce(jsonb_agg(to_jsonb(t) - 'espacio_id'), '[]') from public.san_participantes t where t.espacio_id = e.id),
      'san_pagos', (select coalesce(jsonb_agg(to_jsonb(t) - 'espacio_id'), '[]') from public.san_pagos t where t.espacio_id = e.id),
      'recurrentes', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.recurrentes t where t.espacio_id = e.id),
      'etiquetas', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.etiquetas t where t.espacio_id = e.id),
      'valoraciones', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.valoraciones t where t.espacio_id = e.id),
      'cierres', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.cierres t where t.espacio_id = e.id),
      'avisos', (select coalesce(jsonb_agg(to_jsonb(t) - 'espacio_id'), '[]') from public.avisos t where t.espacio_id = e.id),
      'miembros', (select coalesce(jsonb_agg(jsonb_build_object('usuario_id', t.usuario_id, 'rol', t.rol, 'desde', t.creado_en)), '[]')
        from public.espacio_miembros t where t.espacio_id = e.id),
      'actividad', (select coalesce(jsonb_agg(to_jsonb(t) - 'espacio_id' order by t.id), '[]') from public.bitacora t where t.espacio_id = e.id),
      -- La dirección para reenviar correos funciona como una llave: se dice que existe, no cuál es.
      'buzon', (select jsonb_build_object('creado_en', t.creado_en) from public.buzones t where t.espacio_id = e.id)
    )), '[]') from public.espacios e where e.id in (select espacio_id from public.espacio_miembros where usuario_id = v_uid))
  ) into r;
  return r;
end;
$$;
revoke execute on function public.exportar_datos() from public, anon;
grant execute on function public.exportar_datos() to authenticated;
