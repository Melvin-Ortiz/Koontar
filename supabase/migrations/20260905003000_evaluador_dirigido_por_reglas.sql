-- El evaluador pasa a leer `reglas_alerta`, y el catálogo de §5.13 se completa.
--
-- Antes: 4 condiciones cableadas, umbrales globales por espacio, canales sin
-- lector. Ahora: el bucle exterior son las REGLAS del espacio, cada una con sus
-- propios parámetros y sus propios canales, y hay once condiciones.
--
-- ── Cómo degrada una regla rota ──────────────────────────────────────────
--
-- El riesgo evidente de un evaluador dirigido por datos es que una fila mala
-- tumbe la evaluación nocturna entera — el mismo patrón que la purga de la
-- papelera, que un solo movimiento con adjunto dejaba sin correr. Aquí no puede
-- pasar por dos motivos:
--
--   1. `reglas_alerta.codigo` tiene FK contra el catálogo, así que un código
--      inventado no entra en la tabla.
--   2. Aun así, cada regla se evalúa dentro de su propio bloque con
--      `exception when others`: si una falla, se anota y el bucle sigue con la
--      siguiente. Una regla rota apaga su propia condición, nunca las otras
--      diez.
--
-- ── Sobre las cuatro condiciones que la fase anterior no implementó ──────
--
-- `DESIGN-produccion-v2.md` las dejó fuera con un buen argumento: sin historial
-- suficiente, fingirlas produce avisos falsos. El argumento se conserva y se
-- convierte en código: `gasto_inusual` y `fondo_emergencia_bajo` declaran
-- `minimo_historial` y NO evalúan por debajo de esa muestra. `gasto_inusual`
-- además nace apagada. La condición existe; el ruido, no.

-- ── Lector de parámetros de una regla ────────────────────────────────────

/**
 * Lee un parámetro numérico de una regla, con respaldo.
 *
 * Tolerante a propósito: una regla a la que le falta un parámetro —porque el
 * catálogo ganó uno nuevo después de que se sembrara— usa el respaldo en vez de
 * fallar. Y un valor no numérico (alguien editó el jsonb a mano) tampoco
 * revienta: se ignora. El caso "la regla está mal" no debe costar el aviso.
 */
create or replace function fn_param_regla(p_parametros jsonb, p_clave text, p_respaldo numeric)
returns numeric
language plpgsql
immutable
as $$
declare
  v_texto text;
begin
  v_texto := p_parametros ->> p_clave;
  if v_texto is null or v_texto !~ '^-?[0-9]+(\.[0-9]+)?$' then
    return p_respaldo;
  end if;
  return v_texto::numeric;
end;
$$;

comment on function fn_param_regla(jsonb, text, numeric) is
  'Parámetro numérico de una regla de alerta, con respaldo si falta o está malformado.';

-- ── El evaluador ─────────────────────────────────────────────────────────

create or replace function fn_evaluar_alertas(p_espacio_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_creadas integer := 0;
  g record;   -- regla en curso
  r record;   -- entidad evaluada
  v_dias integer;
  v_pct numeric;
  v_monto numeric;
  v_k numeric;
  v_min integer;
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

    -- Red de seguridad: un espacio anterior al catálogo, o al que le falten
    -- reglas porque el catálogo creció, se pone al día aquí. Es idempotente y
    -- barato; sin esto, migrar a "dirigido por tabla" apagaría las alertas de
    -- un espacio sin que nada avisara.
    perform fn_sembrar_reglas_alerta(p_espacio_id);
  end if;

  for g in
    select
      ra.id as regla_id, ra.espacio_id, ra.codigo, ra.parametros, ra.canal,
      c.severidad_default, c.ruta,
      (now() at time zone coalesce(e.timezone, 'UTC'))::date as hoy,
      to_char((now() at time zone coalesce(e.timezone, 'UTC'))::date, 'YYYY-MM') as mes
    from reglas_alerta ra
    join alerta_condiciones c on c.codigo = ra.codigo
    join espacios e on e.id = ra.espacio_id
    where ra.estado = 'activo'
      and ra.activa
      and e.estado = 'activo'
      and (p_espacio_id is null or ra.espacio_id = p_espacio_id)
    order by c.orden
  loop
    begin
      -- ═══ 1. Cuota de préstamo próxima ═══════════════════════════════════
      if g.codigo = 'pago_prestamo_proximo' then
        v_dias := fn_param_regla(g.parametros, 'dias', 3)::int;
        for r in
          select d.id, d.nombre, d.dia_pago
          from deudas d
          where d.espacio_id = g.espacio_id and d.estado = 'activo'
            and d.dia_pago is not null and d.saldo_actual > 0
        loop
          if r.dia_pago - extract(day from g.hoy)::int between 0 and v_dias then
            insert into alertas_generadas
              (espacio_id, regla_id, codigo, severidad, titulo, cuerpo, ruta, canal, clave_ocurrencia)
            values (g.espacio_id, g.regla_id, g.codigo, g.severidad_default,
              'Se acerca el pago de ' || r.nombre,
              'Tu cuota vence el día ' || r.dia_pago || ' de este mes.',
              g.ruta, g.canal, g.codigo || ':' || r.id || ':' || g.mes)
            on conflict do nothing;
            if found then v_creadas := v_creadas + 1; end if;
          end if;
        end loop;

      -- ═══ 2. Corte de tarjeta ════════════════════════════════════════════
      elsif g.codigo = 'corte_tarjeta' then
        v_dias := fn_param_regla(g.parametros, 'dias', 2)::int;
        for r in
          select t.id, t.alias, t.dia_corte
          from tarjetas_credito t
          where t.espacio_id = g.espacio_id and t.estado = 'activo'
            and t.dia_corte is not null
        loop
          if r.dia_corte - extract(day from g.hoy)::int between 0 and v_dias then
            insert into alertas_generadas
              (espacio_id, regla_id, codigo, severidad, titulo, cuerpo, ruta, canal, clave_ocurrencia)
            values (g.espacio_id, g.regla_id, g.codigo, g.severidad_default,
              'Corte de ' || coalesce(r.alias, 'tu tarjeta'),
              'Lo que compres después del día ' || r.dia_corte || ' entra en el próximo estado de cuenta.',
              g.ruta, g.canal, g.codigo || ':' || r.id || ':' || g.mes)
            on conflict do nothing;
            if found then v_creadas := v_creadas + 1; end if;
          end if;
        end loop;

      -- ═══ 3. Pago de tarjeta por vencer ══════════════════════════════════
      -- §5.13 la pide y no existía. Es distinta del corte: el corte cierra el
      -- consumo del ciclo, esta avisa de que hay que PAGAR o llega el interés
      -- revolvente. Solo con saldo pendiente: sin deuda no hay nada que pagar.
      elsif g.codigo = 'pago_tarjeta_vence' then
        v_dias := fn_param_regla(g.parametros, 'dias', 3)::int;
        for r in
          select t.id, t.alias, t.dia_pago, d.saldo_actual
          from tarjetas_credito t
          join deudas d on d.id = t.deuda_id
          where t.espacio_id = g.espacio_id and t.estado = 'activo'
            and d.estado = 'activo' and t.dia_pago is not null
            and d.saldo_actual > 0
        loop
          if r.dia_pago - extract(day from g.hoy)::int between 0 and v_dias then
            insert into alertas_generadas
              (espacio_id, regla_id, codigo, severidad, titulo, cuerpo, ruta, canal, clave_ocurrencia)
            values (g.espacio_id, g.regla_id, g.codigo, g.severidad_default,
              'Vence el pago de ' || coalesce(r.alias, 'tu tarjeta'),
              'La fecha límite es el día ' || r.dia_pago || '. Después empieza a correr el interés revolvente.',
              g.ruta, g.canal, g.codigo || ':' || r.id || ':' || g.mes)
            on conflict do nothing;
            if found then v_creadas := v_creadas + 1; end if;
          end if;
        end loop;

      -- ═══ 4. Utilización alta ════════════════════════════════════════════
      elsif g.codigo = 'utilizacion_alta' then
        v_pct := fn_param_regla(g.parametros, 'pct', 50);
        for r in
          select t.id, t.alias, d.saldo_actual, t.limite_credito
          from tarjetas_credito t
          join deudas d on d.id = t.deuda_id
          where t.espacio_id = g.espacio_id and t.estado = 'activo'
            and d.estado = 'activo' and t.limite_credito > 0
        loop
          if (r.saldo_actual / r.limite_credito) * 100 >= v_pct then
            insert into alertas_generadas
              (espacio_id, regla_id, codigo, severidad, titulo, cuerpo, ruta, canal, clave_ocurrencia)
            values (g.espacio_id, g.regla_id, g.codigo, g.severidad_default,
              coalesce(r.alias, 'Tu tarjeta') || ' está al ' ||
                round((r.saldo_actual / r.limite_credito) * 100) || '%',
              'Por encima del ' || round(v_pct) || '% la utilización empieza a pesar en tu perfil de crédito.',
              g.ruta, g.canal, g.codigo || ':' || r.id || ':' || g.mes)
            on conflict do nothing;
            if found then v_creadas := v_creadas + 1; end if;
          end if;
        end loop;

      -- ═══ 5. Presupuesto al límite ═══════════════════════════════════════
      elsif g.codigo = 'presupuesto_al_limite' then
        v_pct := fn_param_regla(g.parametros, 'pct', 90);
        for r in
          select pl.id, c.nombre as categoria, pl.monto_fijo,
            coalesce((
              select sum(m.monto) from movimientos m
              where m.espacio_id = p.espacio_id and m.categoria_id = pl.categoria_id
                and m.estado = 'activo' and m.tipo = 'gasto'
                and m.fecha::date between p.fecha_inicio and p.fecha_fin
            ), 0) as gastado
          from presupuesto_lineas pl
          join presupuestos p on p.id = pl.presupuesto_id
          join categorias c on c.id = pl.categoria_id
          where p.espacio_id = g.espacio_id
            and pl.estado = 'activo' and p.estado = 'activo' and p.cerrado = false
            and pl.monto_fijo > 0
            and g.hoy between p.fecha_inicio and p.fecha_fin
        loop
          if (r.gastado / r.monto_fijo) * 100 >= v_pct then
            insert into alertas_generadas
              (espacio_id, regla_id, codigo, severidad, titulo, cuerpo, ruta, canal, clave_ocurrencia)
            values (g.espacio_id, g.regla_id, g.codigo,
              -- Pasarse del presupuesto no es lo mismo que acercarse: la
              -- severidad escala aunque la regla declare 'aviso'.
              (case when r.gastado >= r.monto_fijo then 'critica' else g.severidad_default::text end)::severidad_alerta,
              r.categoria || ': ' || round((r.gastado / r.monto_fijo) * 100) || '% del presupuesto',
              case when r.gastado >= r.monto_fijo
                   then 'Ya pasaste lo que habías presupuestado para esta categoría.'
                   else 'Te queda poco margen en esta categoría este mes.' end,
              g.ruta, g.canal, g.codigo || ':' || r.id || ':' || g.mes)
            on conflict do nothing;
            if found then v_creadas := v_creadas + 1; end if;
          end if;
        end loop;

      -- ═══ 6. Saldo bajo ══════════════════════════════════════════════════
      -- La clave de ocurrencia lleva el MES, no el día: si llevara el día, una
      -- cuenta que pasa el mes por debajo del umbral generaría treinta avisos
      -- idénticos. El coste es que un saldo que baja, se recupera y vuelve a
      -- bajar en el mismo mes solo avisa una vez — preferible al ruido diario.
      elsif g.codigo = 'saldo_bajo' then
        v_monto := fn_param_regla(g.parametros, 'monto', 1000);
        for r in
          select c.id, coalesce(c.alias, c.nombre) as nombre, c.saldo_actual
          from cuentas c
          where c.espacio_id = g.espacio_id and c.estado = 'activo'
            and c.tipo in ('bancaria', 'efectivo', 'billetera_digital')
            and c.saldo_actual < v_monto
        loop
          insert into alertas_generadas
            (espacio_id, regla_id, codigo, severidad, titulo, cuerpo, ruta, canal, clave_ocurrencia)
          values (g.espacio_id, g.regla_id, g.codigo, g.severidad_default,
            'Saldo bajo en ' || r.nombre,
            'Te quedan ' || round(r.saldo_actual, 2) || ' y tu aviso está puesto en ' || round(v_monto, 2) || '.',
            g.ruta, g.canal, g.codigo || ':' || r.id || ':' || g.mes)
          on conflict do nothing;
          if found then v_creadas := v_creadas + 1; end if;
        end loop;

      -- ═══ 7. Meta en riesgo ══════════════════════════════════════════════
      -- Compara los meses que faltan de calendario con los que hacen falta al
      -- ritmo de aporte actual. Sin aporte sugerido no se evalúa: sin ritmo no
      -- hay proyección, y adivinar uno sería inventarse el aviso.
      elsif g.codigo = 'meta_en_riesgo' then
        v_pct := fn_param_regla(g.parametros, 'tolerancia_pct', 10);
        for r in
          select v.objetivo_ahorro_id as id, v.nombre, v.monto_objetivo, v.monto_acumulado,
                 v.fecha_objetivo, o.aporte_mensual_sugerido
          from v_objetivos_ahorro_progreso v
          join objetivos_ahorro o on o.id = v.objetivo_ahorro_id
          where v.espacio_id = g.espacio_id
            and o.estado = 'activo'
            and v.fecha_objetivo is not null
            and v.fecha_objetivo > g.hoy
            and coalesce(o.aporte_mensual_sugerido, 0) > 0
            and v.monto_acumulado < v.monto_objetivo
        loop
          declare
            v_meses_calendario numeric := (r.fecha_objetivo - g.hoy) / 30.44;
            v_meses_necesarios numeric :=
              (r.monto_objetivo - r.monto_acumulado) / r.aporte_mensual_sugerido;
          begin
            if v_meses_necesarios > v_meses_calendario * (1 + v_pct / 100) then
              insert into alertas_generadas
                (espacio_id, regla_id, codigo, severidad, titulo, cuerpo, ruta, canal, clave_ocurrencia)
              values (g.espacio_id, g.regla_id, g.codigo, g.severidad_default,
                r.nombre || ' no llega a tiempo',
                'Al ritmo actual necesitas ' || round(v_meses_necesarios, 1) ||
                  ' meses y te quedan ' || round(v_meses_calendario, 1) || '.',
                g.ruta, g.canal, g.codigo || ':' || r.id || ':' || g.mes)
              on conflict do nothing;
              if found then v_creadas := v_creadas + 1; end if;
            end if;
          end;
        end loop;

      -- ═══ 8. Fondo de emergencia bajo ════════════════════════════════════
      -- Requiere historial: la cobertura se mide contra el gasto mensual
      -- promedio, y con un solo mes ese "promedio" es un dato suelto que una
      -- reparación del carro dispara entero. Por debajo del mínimo NO evalúa.
      elsif g.codigo = 'fondo_emergencia_bajo' then
        v_monto := fn_param_regla(g.parametros, 'meses_minimos', 3);
        v_min := fn_param_regla(g.parametros, 'minimo_historial', 3)::int;
        for r in
          select v.objetivo_ahorro_id as id, v.nombre, v.monto_acumulado
          from v_objetivos_ahorro_progreso v
          join objetivos_ahorro o on o.id = v.objetivo_ahorro_id
          where v.espacio_id = g.espacio_id
            and o.estado = 'activo' and o.tipo = 'fondo_emergencia'
        loop
          declare
            v_meses_con_datos integer;
            v_gasto_promedio numeric;
            v_cobertura numeric;
          begin
            select count(*), coalesce(avg(total), 0)
              into v_meses_con_datos, v_gasto_promedio
              from (
                select sum(m.monto) as total
                from movimientos m
                where m.espacio_id = g.espacio_id and m.estado = 'activo'
                  and m.tipo = 'gasto'
                  and m.fecha::date >= g.hoy - interval '12 months'
                group by to_char(m.fecha::date, 'YYYY-MM')
              ) meses;

            if v_meses_con_datos >= v_min and v_gasto_promedio > 0 then
              v_cobertura := r.monto_acumulado / v_gasto_promedio;
              if v_cobertura < v_monto then
                insert into alertas_generadas
                  (espacio_id, regla_id, codigo, severidad, titulo, cuerpo, ruta, canal, clave_ocurrencia)
                values (g.espacio_id, g.regla_id, g.codigo, g.severidad_default,
                  r.nombre || ' cubre ' || round(v_cobertura, 1) || ' meses',
                  'Tu objetivo es cubrir al menos ' || round(v_monto, 1) ||
                    ' meses de gasto. Calculado sobre ' || v_meses_con_datos || ' meses de historial.',
                  g.ruta, g.canal, g.codigo || ':' || r.id || ':' || g.mes)
                on conflict do nothing;
                if found then v_creadas := v_creadas + 1; end if;
              end if;
            end if;
          end;
        end loop;

      -- ═══ 9. Suscripción o recurrente por vencer ═════════════════════════
      -- La clave lleva la FECHA de la ocurrencia, no el mes: una plantilla
      -- semanal toca cuatro veces al mes y las cuatro merecen su aviso.
      elsif g.codigo = 'suscripcion_por_vencer' then
        v_dias := fn_param_regla(g.parametros, 'dias', 5)::int;
        for r in
          select pr.id, pr.descripcion, pr.monto, pr.proxima_fecha
          from plantillas_recurrentes pr
          where pr.espacio_id = g.espacio_id and pr.estado = 'activo' and pr.activa
            and pr.proxima_fecha is not null
            and pr.proxima_fecha between g.hoy and g.hoy + v_dias
        loop
          insert into alertas_generadas
            (espacio_id, regla_id, codigo, severidad, titulo, cuerpo, ruta, canal, clave_ocurrencia)
          values (g.espacio_id, g.regla_id, g.codigo, g.severidad_default,
            r.descripcion || ' toca el ' || to_char(r.proxima_fecha, 'DD/MM'),
            'Son ' || round(r.monto, 2) || '. Te avisamos con ' || v_dias || ' días.',
            g.ruta, g.canal, g.codigo || ':' || r.id || ':' || to_char(r.proxima_fecha, 'YYYY-MM-DD'))
          on conflict do nothing;
          if found then v_creadas := v_creadas + 1; end if;
        end loop;

      -- ═══ 10. Conciliación pendiente ═════════════════════════════════════
      -- Solo cuentas bancarias: el efectivo no tiene extracto contra el que
      -- conciliar, y avisar de que "no has conciliado tu efectivo" sería pedir
      -- algo imposible. Una cuenta nunca conciliada cuenta desde su creación.
      elsif g.codigo = 'conciliacion_pendiente' then
        v_dias := fn_param_regla(g.parametros, 'dias', 35)::int;
        for r in
          select c.id, coalesce(c.alias, c.nombre) as nombre,
                 coalesce(c.fecha_ultima_conciliacion, c.created_at::date) as desde
          from cuentas c
          where c.espacio_id = g.espacio_id and c.estado = 'activo'
            and c.tipo = 'bancaria'
            and coalesce(c.fecha_ultima_conciliacion, c.created_at::date) < g.hoy - v_dias
        loop
          insert into alertas_generadas
            (espacio_id, regla_id, codigo, severidad, titulo, cuerpo, ruta, canal, clave_ocurrencia)
          values (g.espacio_id, g.regla_id, g.codigo, g.severidad_default,
            r.nombre || ' lleva sin conciliar',
            'Última conciliación: ' || to_char(r.desde, 'DD/MM/YYYY') ||
              '. Conciliar es lo que detecta cargos que no reconoces.',
            g.ruta, g.canal, g.codigo || ':' || r.id || ':' || g.mes)
          on conflict do nothing;
          if found then v_creadas := v_creadas + 1; end if;
        end loop;

      -- ═══ 11. Gasto inusual (μ + k·σ) ════════════════════════════════════
      -- La condición que más fácil se vuelve ruido, y por eso la única que nace
      -- apagada. Tres cautelas: se mira solo el gasto de HOY (no se reabre el
      -- pasado), la estadística EXCLUYE el propio movimiento (si no, un gasto
      -- enorme se sube a sí mismo la media), y hace falta una muestra mínima en
      -- esa categoría. Sin las tres, avisa de todo el primer día.
      elsif g.codigo = 'gasto_inusual' then
        v_k := fn_param_regla(g.parametros, 'k', 2);
        v_min := fn_param_regla(g.parametros, 'minimo_historial', 6)::int;
        for r in
          select m.id, m.monto, m.descripcion, m.categoria_id, c.nombre as categoria
          from movimientos m
          join categorias c on c.id = m.categoria_id
          where m.espacio_id = g.espacio_id and m.estado = 'activo'
            and m.tipo = 'gasto' and m.fecha::date = g.hoy
        loop
          declare
            v_n integer;
            v_mu numeric;
            v_sigma numeric;
            v_umbral numeric;
          begin
            select count(*), coalesce(avg(m2.monto), 0), coalesce(stddev_samp(m2.monto), 0)
              into v_n, v_mu, v_sigma
              from movimientos m2
              where m2.espacio_id = g.espacio_id and m2.estado = 'activo'
                and m2.tipo = 'gasto' and m2.categoria_id = r.categoria_id
                and m2.id <> r.id
                and m2.fecha::date >= g.hoy - interval '12 months';

            if v_n >= v_min and v_sigma > 0 then
              v_umbral := v_mu + v_k * v_sigma;
              if r.monto > v_umbral then
                insert into alertas_generadas
                  (espacio_id, regla_id, codigo, severidad, titulo, cuerpo, ruta, canal, clave_ocurrencia)
                values (g.espacio_id, g.regla_id, g.codigo, g.severidad_default,
                  'Gasto fuera de lo normal en ' || r.categoria,
                  coalesce(r.descripcion, 'Un gasto') || ' de ' || round(r.monto, 2) ||
                    '. Lo habitual en esta categoría ronda ' || round(v_mu, 2) || '.',
                  g.ruta, g.canal, g.codigo || ':' || r.id)
                on conflict do nothing;
                if found then v_creadas := v_creadas + 1; end if;
              end if;
            end if;
          end;
        end loop;

      end if;

    exception when others then
      -- Una regla rota apaga su propia condición, nunca las otras diez.
      raise warning 'Regla % (%) falló al evaluar: %', g.regla_id, g.codigo, sqlerrm;
    end;
  end loop;

  return v_creadas;
end;
$$;

comment on function fn_evaluar_alertas(uuid) is
  'Evalúa las reglas activas de reglas_alerta (§5.13) en la zona horaria de cada espacio. Idempotente por clave_ocurrencia. Con sesión exige membresía. Una regla que falla no detiene a las demás.';

grant execute on function fn_evaluar_alertas(uuid) to authenticated;
