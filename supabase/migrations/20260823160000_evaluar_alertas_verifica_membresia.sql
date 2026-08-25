-- Endurece `fn_evaluar_alertas`: comprueba que quien la llama pertenece al
-- espacio que pide evaluar.
--
-- ── El agujero ───────────────────────────────────────────────────────────
--
-- La función es SECURITY DEFINER (tiene que serlo: inserta en
-- `alertas_generadas`, que a propósito no tiene policy de INSERT para
-- `authenticated`, para que nadie pueda fabricarse avisos). Y se le concedió
-- `execute` a `authenticated` para que la app pueda evaluar al abrir la
-- pantalla, pasando su `espacio_id`.
--
-- Puestas las dos cosas juntas, cualquier usuario autenticado podía llamar
-- `fn_evaluar_alertas('<uuid de otro espacio>')` y disparar la generación de
-- alertas en un espacio ajeno.
--
-- El daño es acotado —no puede LEER lo generado, porque la policy de SELECT
-- filtra por `espacio_id`, y el contenido se calcula de los datos de ese mismo
-- espacio, así que no se filtra nada— pero permite escribir en tablas de otro
-- y hacer trabajo en su nombre. Que el impacto sea pequeño no lo vuelve
-- aceptable: la comprobación cuesta una línea.
--
-- Se comprueba solo cuando hay sesión (`auth.uid()` no es null). Sin sesión la
-- llamada viene del trabajo de pg_cron, que evalúa todos los espacios por
-- diseño y no tiene ninguna membresía que enseñar.

create or replace function fn_evaluar_alertas(p_espacio_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_creadas integer := 0;
  v_mes text := to_char(current_date, 'YYYY-MM');
  r record;
begin
  -- Puerta de entrada: con sesión, solo tus espacios.
  if auth.uid() is not null then
    if p_espacio_id is null then
      raise exception 'Indica el espacio a evaluar.';
    end if;

    if not exists (
      select 1 from espacio_miembros m
      where m.espacio_id = p_espacio_id
        and m.usuario_id = auth.uid()
        and m.estado = 'activo'
    ) then
      raise exception 'No perteneces a ese espacio.';
    end if;
  end if;

  -- 1. Cuota de préstamo próxima ---------------------------------------
  for r in
    select d.id, d.espacio_id, d.nombre, d.dia_pago, d.cuota_fija,
           fn_parametro_numero(d.espacio_id, 'alertas.pago_prestamo_proximo.dias', 3)::int as dias
    from deudas d
    where d.estado = 'activo'
      and d.dia_pago is not null
      and d.saldo_actual > 0
      and (p_espacio_id is null or d.espacio_id = p_espacio_id)
  loop
    if r.dia_pago - extract(day from current_date)::int between 0 and r.dias then
      insert into alertas_generadas (espacio_id, codigo, severidad, titulo, cuerpo, ruta, clave_ocurrencia)
      values (
        r.espacio_id, 'pago_prestamo_proximo', 'aviso',
        'Se acerca el pago de ' || r.nombre,
        'Tu cuota vence el día ' || r.dia_pago || ' de este mes.',
        '/deudas',
        'pago_prestamo_proximo:' || r.id || ':' || v_mes
      )
      on conflict do nothing;
      if found then v_creadas := v_creadas + 1; end if;
    end if;
  end loop;

  -- 2. Corte de tarjeta próximo -----------------------------------------
  for r in
    select t.id, t.espacio_id, t.alias, t.dia_corte,
           fn_parametro_numero(t.espacio_id, 'alertas.corte_tarjeta.dias', 2)::int as dias
    from tarjetas_credito t
    where t.estado = 'activo'
      and t.dia_corte is not null
      and (p_espacio_id is null or t.espacio_id = p_espacio_id)
  loop
    if r.dia_corte - extract(day from current_date)::int between 0 and r.dias then
      insert into alertas_generadas (espacio_id, codigo, severidad, titulo, cuerpo, ruta, clave_ocurrencia)
      values (
        r.espacio_id, 'corte_tarjeta', 'info',
        'Corte de ' || coalesce(r.alias, 'tu tarjeta'),
        'Lo que compres después del día ' || r.dia_corte || ' entra en el próximo estado de cuenta.',
        '/deudas',
        'corte_tarjeta:' || r.id || ':' || v_mes
      )
      on conflict do nothing;
      if found then v_creadas := v_creadas + 1; end if;
    end if;
  end loop;

  -- 3. Utilización de tarjeta alta --------------------------------------
  for r in
    select t.id, t.espacio_id, t.alias, d.saldo_actual, t.limite_credito,
           fn_parametro_numero(t.espacio_id, 'tarjeta.utilizacion.amarillo', 50) as umbral
    from tarjetas_credito t
    join deudas d on d.id = t.deuda_id
    where t.estado = 'activo'
      and d.estado = 'activo'
      and t.limite_credito > 0
      and (p_espacio_id is null or t.espacio_id = p_espacio_id)
  loop
    if (r.saldo_actual / r.limite_credito) * 100 >= r.umbral then
      insert into alertas_generadas (espacio_id, codigo, severidad, titulo, cuerpo, ruta, clave_ocurrencia)
      values (
        r.espacio_id, 'utilizacion_alta', 'critica',
        coalesce(r.alias, 'Tu tarjeta') || ' está al ' ||
          round((r.saldo_actual / r.limite_credito) * 100) || '%',
        'Por encima del ' || round(r.umbral) || '% la utilización empieza a pesar en tu perfil de crédito.',
        '/deudas',
        'utilizacion_alta:' || r.id || ':' || v_mes
      )
      on conflict do nothing;
      if found then v_creadas := v_creadas + 1; end if;
    end if;
  end loop;

  -- 4. Categoría del presupuesto al límite -------------------------------
  for r in
    select
      pl.id, p.espacio_id, c.nombre as categoria, pl.monto_fijo,
      coalesce((
        select sum(m.monto) from movimientos m
        where m.espacio_id = p.espacio_id
          and m.categoria_id = pl.categoria_id
          and m.estado = 'activo'
          and m.tipo = 'gasto'
          and m.fecha::date between p.fecha_inicio and p.fecha_fin
      ), 0) as gastado,
      fn_parametro_numero(p.espacio_id, 'alertas.presupuesto_al_limite.pct', 90) as umbral
    from presupuesto_lineas pl
    join presupuestos p on p.id = pl.presupuesto_id
    join categorias c on c.id = pl.categoria_id
    where pl.estado = 'activo'
      and p.estado = 'activo'
      and p.cerrado = false
      and pl.monto_fijo > 0
      and current_date between p.fecha_inicio and p.fecha_fin
      and (p_espacio_id is null or p.espacio_id = p_espacio_id)
  loop
    if (r.gastado / r.monto_fijo) * 100 >= r.umbral then
      insert into alertas_generadas (espacio_id, codigo, severidad, titulo, cuerpo, ruta, clave_ocurrencia)
      values (
        r.espacio_id, 'presupuesto_al_limite',
        (case when r.gastado >= r.monto_fijo then 'critica' else 'aviso' end)::severidad_alerta,
        r.categoria || ': ' || round((r.gastado / r.monto_fijo) * 100) || '% del presupuesto',
        case when r.gastado >= r.monto_fijo
             then 'Ya pasaste lo que habías presupuestado para esta categoría.'
             else 'Te queda poco margen en esta categoría este mes.' end,
        '/presupuesto',
        'presupuesto_al_limite:' || r.id || ':' || v_mes
      )
      on conflict do nothing;
      if found then v_creadas := v_creadas + 1; end if;
    end if;
  end loop;

  return v_creadas;
end;
$$;

comment on function fn_evaluar_alertas(uuid) is
  'Evalúa las condiciones de §5.13 e inserta en alertas_generadas. Idempotente por clave_ocurrencia. Con sesión activa exige membresía en el espacio; sin sesión (pg_cron) recorre todos.';
