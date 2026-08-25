-- El evaluador de alertas debe razonar en la ZONA HORARIA DEL ESPACIO, no en UTC.
--
-- ── El fallo ─────────────────────────────────────────────────────────────
--
-- `fn_evaluar_alertas` comparaba `dia_pago` y `dia_corte` contra
-- `extract(day from current_date)`. En Supabase el servidor corre en UTC, así
-- que desde las 20:00 hora de RD (UTC-4) la base ya cree que es el día
-- siguiente. Consecuencia concreta: una cuota que vence HOY no generaba su
-- aviso si el usuario abría la app por la noche — justo cuando la gente revisa
-- sus finanzas.
--
-- Lo encontró `scripts/qa/verificar-alertas.cjs` sembrando una deuda con
-- `dia_pago` = hoy y comprobando que el aviso aparecía. Leyendo el SQL no se
-- ve: la fórmula parece correcta hasta que se sabe en qué zona corre el
-- servidor.
--
-- ── El arreglo ───────────────────────────────────────────────────────────
--
-- Cada espacio guarda su `timezone` desde el onboarding
-- ('America/Santo_Domingo'). Se une `espacios` y se calcula el "hoy" de cada
-- uno. `coalesce(..., 'UTC')` cubre espacios anteriores a ese campo: para ellos
-- el comportamiento no cambia, que es lo correcto — no se puede adivinar dónde
-- vive alguien que nunca lo dijo.
--
-- El mes de `clave_ocurrencia` también se calcula en la zona del espacio. Si no,
-- el día 31 a las 21:00 hora local el aviso se archivaría bajo el mes siguiente
-- y volvería a dispararse al día siguiente como si fuera nuevo.

create or replace function fn_evaluar_alertas(p_espacio_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_creadas integer := 0;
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
    select d.id, d.espacio_id, d.nombre, d.dia_pago,
           fn_parametro_numero(d.espacio_id, 'alertas.pago_prestamo_proximo.dias', 3)::int as dias,
           (now() at time zone coalesce(e.timezone, 'UTC'))::date as hoy,
           to_char((now() at time zone coalesce(e.timezone, 'UTC'))::date, 'YYYY-MM') as mes
    from deudas d
    join espacios e on e.id = d.espacio_id
    where d.estado = 'activo'
      and d.dia_pago is not null
      and d.saldo_actual > 0
      and (p_espacio_id is null or d.espacio_id = p_espacio_id)
  loop
    if r.dia_pago - extract(day from r.hoy)::int between 0 and r.dias then
      insert into alertas_generadas (espacio_id, codigo, severidad, titulo, cuerpo, ruta, clave_ocurrencia)
      values (
        r.espacio_id, 'pago_prestamo_proximo', 'aviso',
        'Se acerca el pago de ' || r.nombre,
        'Tu cuota vence el día ' || r.dia_pago || ' de este mes.',
        '/deudas',
        'pago_prestamo_proximo:' || r.id || ':' || r.mes
      )
      on conflict do nothing;
      if found then v_creadas := v_creadas + 1; end if;
    end if;
  end loop;

  -- 2. Corte de tarjeta próximo -----------------------------------------
  for r in
    select t.id, t.espacio_id, t.alias, t.dia_corte,
           fn_parametro_numero(t.espacio_id, 'alertas.corte_tarjeta.dias', 2)::int as dias,
           (now() at time zone coalesce(e.timezone, 'UTC'))::date as hoy,
           to_char((now() at time zone coalesce(e.timezone, 'UTC'))::date, 'YYYY-MM') as mes
    from tarjetas_credito t
    join espacios e on e.id = t.espacio_id
    where t.estado = 'activo'
      and t.dia_corte is not null
      and (p_espacio_id is null or t.espacio_id = p_espacio_id)
  loop
    if r.dia_corte - extract(day from r.hoy)::int between 0 and r.dias then
      insert into alertas_generadas (espacio_id, codigo, severidad, titulo, cuerpo, ruta, clave_ocurrencia)
      values (
        r.espacio_id, 'corte_tarjeta', 'info',
        'Corte de ' || coalesce(r.alias, 'tu tarjeta'),
        'Lo que compres después del día ' || r.dia_corte || ' entra en el próximo estado de cuenta.',
        '/deudas',
        'corte_tarjeta:' || r.id || ':' || r.mes
      )
      on conflict do nothing;
      if found then v_creadas := v_creadas + 1; end if;
    end if;
  end loop;

  -- 3. Utilización de tarjeta alta --------------------------------------
  for r in
    select t.id, t.espacio_id, t.alias, d.saldo_actual, t.limite_credito,
           fn_parametro_numero(t.espacio_id, 'tarjeta.utilizacion.amarillo', 50) as umbral,
           to_char((now() at time zone coalesce(e.timezone, 'UTC'))::date, 'YYYY-MM') as mes
    from tarjetas_credito t
    join deudas d on d.id = t.deuda_id
    join espacios e on e.id = t.espacio_id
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
        'utilizacion_alta:' || r.id || ':' || r.mes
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
      fn_parametro_numero(p.espacio_id, 'alertas.presupuesto_al_limite.pct', 90) as umbral,
      to_char((now() at time zone coalesce(e.timezone, 'UTC'))::date, 'YYYY-MM') as mes
    from presupuesto_lineas pl
    join presupuestos p on p.id = pl.presupuesto_id
    join categorias c on c.id = pl.categoria_id
    join espacios e on e.id = p.espacio_id
    where pl.estado = 'activo'
      and p.estado = 'activo'
      and p.cerrado = false
      and pl.monto_fijo > 0
      and (now() at time zone coalesce(e.timezone, 'UTC'))::date
          between p.fecha_inicio and p.fecha_fin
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
        'presupuesto_al_limite:' || r.id || ':' || r.mes
      )
      on conflict do nothing;
      if found then v_creadas := v_creadas + 1; end if;
    end if;
  end loop;

  return v_creadas;
end;
$$;

comment on function fn_evaluar_alertas(uuid) is
  'Evalúa las condiciones de §5.13 en la zona horaria de cada espacio e inserta en alertas_generadas. Idempotente por clave_ocurrencia. Con sesión activa exige membresía.';
