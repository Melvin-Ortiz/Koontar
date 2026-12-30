-- Los avisos de pagos y presupuestos no se creaban nunca: el trabajo de cada hora corre sin
-- sesión, y las lecturas que usa exigen ser miembro del espacio. Ahora evalúa cada espacio en
-- nombre de quien es su dueño, y lo deja como estaba al terminar.
create or replace function public._trabajo_avisos(p_ahora timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
  r record;
  n int := 0;
  errs int := 0;
  det jsonb := '[]';
  hora int;
  v_noche int;
  v_sub text := coalesce(current_setting('request.jwt.claim.sub', true), '');
  v_claims text := coalesce(current_setting('request.jwt.claims', true), '');
begin
  insert into public.ejecuciones (trabajo) values ('avisos') returning id into v_id;
  -- La hora, el silencio y el recordatorio diario salen del perfil de quien es dueño del espacio.
  for r in
    select e.id, e.zona_horaria, m.usuario_id as dueno,
           coalesce(p.hora_avisos, 8) as hora_avisos,
           coalesce(p.recordatorio_diario, true) as recordatorio,
           p.silencio_desde, p.silencio_hasta
    from public.espacios e
    join public.espacio_miembros m on m.espacio_id = e.id and m.rol = 'dueno'
    left join public.perfiles p on p.usuario_id = m.usuario_id
  loop
    begin
      perform set_config('request.jwt.claim.sub', r.dueno::text, true),
        set_config('request.jwt.claims', jsonb_build_object('sub', r.dueno, 'role', 'authenticated')::text, true);
      hora := extract(hour from p_ahora at time zone r.zona_horaria);
      -- Lo que cae en las horas de silencio sale apenas terminan; antes no salía nunca.
      if hora = public._hora_de_salida(r.hora_avisos, r.silencio_desde, r.silencio_hasta) then
        n := n + public.evaluar_avisos_espacio(r.id);
      end if;
      v_noche := public._hora_de_salida(20, r.silencio_desde, r.silencio_hasta);
      if hora = v_noche and r.recordatorio then
        -- Si el silencio termina a la mañana siguiente, se pregunta por el día anterior.
        n := n + public.recordatorio_espacio(r.id, case when v_noche < 20 then 1 else 0 end);
      end if;
    exception when others then
      errs := errs + 1;
      det := det || jsonb_build_object('espacio', r.id, 'error', sqlerrm);
    end;
  end loop;
  perform set_config('request.jwt.claim.sub', v_sub, true), set_config('request.jwt.claims', v_claims, true);
  update public.ejecuciones set fin = now(), procesados = n, errores = errs, detalle = det where id = v_id;
end;
$$;
revoke execute on function public._trabajo_avisos(timestamptz) from public, anon, authenticated;
