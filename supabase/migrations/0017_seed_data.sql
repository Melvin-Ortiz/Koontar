-- Fase 3 — Datos semilla
-- Ref: documento-maestro-diseno.md 2 (contexto RD), 5.2.7 (plantillas
-- porcentuales), 5.9.4 (riesgo por clase), 5.11 (KPIs), 1 (parámetros).
--
-- Nota de alcance: las categorías semilla son un set plano (sin
-- subcategorías) — un punto de partida editable, no el árbol completo; el
-- usuario y/o Fase 4/5 construyen subcategorías sobre esta base clonada por
-- espacio (0004). 70/20/10 y 80/20 se aproximan a los 3 macro-buckets del
-- modelo (necesidad/deseo/ahorro_deuda): "70% gastos totales" se mapea a
-- necesidad=70/deseo=0, y "20% ahorro + 10% deuda" se combina en
-- ahorro_deuda=30, porque el esquema no separa ahorro de deuda como
-- macro-categorías distintas (documento 5.2.7: son plantillas de 3 buckets).

-- Monedas
insert into monedas (codigo_iso, nombre, simbolo, decimales) values
  ('DOP', 'Peso dominicano', 'RD$', 2),
  ('USD', 'Dólar estadounidense', 'US$', 2),
  ('EUR', 'Euro', '€', 2);

-- Bancos dominicanos comunes (2. Plataforma)
insert into bancos (nombre, pais_iso) values
  ('Banco Popular Dominicano', 'DO'),
  ('Banreservas', 'DO'),
  ('BHD', 'DO'),
  ('Banco Santa Cruz', 'DO'),
  ('APAP', 'DO'),
  ('Efectivo / Otro', 'DO');

-- Categorías por defecto (5.2.7: necesidad/deseo/ahorro_deuda)
insert into categoria_plantilla (nombre, tipo, macro_categoria, orden) values
  ('Salario', 'ingreso', null, 1),
  ('Negocio propio', 'ingreso', null, 2),
  ('Regalía pascual', 'ingreso', null, 3),
  ('Rendimientos e intereses', 'ingreso', null, 4),
  ('Otros ingresos', 'ingreso', null, 5),
  ('Vivienda', 'gasto', 'necesidad', 10),
  ('Servicios (luz, agua, internet)', 'gasto', 'necesidad', 11),
  ('Supermercado', 'gasto', 'necesidad', 12),
  ('Transporte', 'gasto', 'necesidad', 13),
  ('Salud', 'gasto', 'necesidad', 14),
  ('Educación', 'gasto', 'necesidad', 15),
  ('Seguros', 'gasto', 'necesidad', 16),
  ('Impuestos', 'gasto', 'necesidad', 17),
  ('Entretenimiento', 'gasto', 'deseo', 20),
  ('Ropa y accesorios', 'gasto', 'deseo', 21),
  ('Restaurantes y delivery', 'gasto', 'deseo', 22),
  ('Otros gastos', 'gasto', 'deseo', 23),
  -- categorías de sistema (5.1.2, 5.8.3, 5.5.5)
  ('Ajuste de conciliación', 'gasto', null, 90),
  ('Intereses de deuda', 'gasto', 'necesidad', 91);

-- Plantillas porcentuales globales (5.2.7 / 5.3)
with p1 as (
  insert into plantillas_porcentuales (nombre, espacio_id) values ('50/30/20 (Elizabeth Warren)', null) returning id
)
insert into plantilla_porcentual_lineas (plantilla_id, macro_categoria, porcentaje, orden)
select id, 'necesidad'::macro_categoria, 50, 1 from p1
union all select id, 'deseo'::macro_categoria, 30, 2 from p1
union all select id, 'ahorro_deuda'::macro_categoria, 20, 3 from p1;

with p2 as (
  insert into plantillas_porcentuales (nombre, espacio_id) values ('70/20/10', null) returning id
)
insert into plantilla_porcentual_lineas (plantilla_id, macro_categoria, porcentaje, orden)
select id, 'necesidad'::macro_categoria, 70, 1 from p2
union all select id, 'deseo'::macro_categoria, 0, 2 from p2
union all select id, 'ahorro_deuda'::macro_categoria, 30, 3 from p2;

with p3 as (
  insert into plantillas_porcentuales (nombre, espacio_id) values ('80/20 (simplificado)', null) returning id
)
insert into plantilla_porcentual_lineas (plantilla_id, macro_categoria, porcentaje, orden)
select id, 'necesidad'::macro_categoria, 80, 1 from p3
union all select id, 'deseo'::macro_categoria, 0, 2 from p3
union all select id, 'ahorro_deuda'::macro_categoria, 20, 3 from p3;

-- Escala de riesgo por clase de activo (5.9.4)
insert into clase_activo_riesgo (clase, riesgo_default, descripcion) values
  ('renta_fija_bancaria', 1, 'Certificados financieros / depósitos a plazo'),
  ('renta_fija_mercado', 2, 'Bonos (Hacienda, BCRD, corporativos)'),
  ('fondos', 2, 'Fondos de inversión abiertos/cerrados'),
  ('bienes_raices', 3, 'Inmuebles de inversión'),
  ('otros', 3, 'Negocio propio, préstamos otorgados, san (turno por cobrar)'),
  ('renta_variable', 4, 'Acciones, ETFs'),
  ('cripto', 5, 'BTC, ETH, stablecoins');

-- Catálogo de KPIs (5.11) — los 7 ★ marcados es_estrella_mvp
insert into kpi_catalogo (codigo, nombre, formula_ref, unidad, es_estrella_mvp, direccion_semaforo, umbral_rojo_default, umbral_amarillo_default, peso_default, orden) values
  ('balance_mes', 'Balance del mes', 'Ingresos - Gastos', 'RD$', true, 'mayor_mejor', 0, null, null, 1),
  ('tasa_ahorro', 'Tasa de ahorro', '(Ingresos - Gastos) / Ingresos', '%', true, 'mayor_mejor', 10, 20, 20, 2),
  ('cobertura_fondo_emergencia', 'Cobertura del fondo de emergencia', 'Fondo / base mensual (5.7)', 'meses', true, 'mayor_mejor', 1, 3, 20, 3),
  ('utilizacion_credito', 'Utilización de crédito', 'Σ saldos tarjetas / Σ límites', '%', true, 'menor_mejor', 50, 30, 15, 4),
  ('dti', 'DTI (carga de deuda)', 'Σ cuotas mensuales / ingreso mensual', '%', true, 'menor_mejor', 40, 30, 20, 5),
  ('patrimonio_neto', 'Patrimonio neto', 'Activos - Pasivos', 'RD$', true, 'informativo', null, null, 10, 6),
  ('ejecucion_presupuesto', 'Ejecución de presupuesto', 'Gasto real / presupuestado', '%', true, 'menor_mejor', 100, 80, 15, 7),
  ('liquidez', 'Liquidez', 'Activos líquidos / gasto mensual promedio', 'meses', false, 'mayor_mejor', 1, 3, null, 8),
  ('endeudamiento_patrimonial', 'Endeudamiento patrimonial', 'Pasivos / Activos', '%', false, 'menor_mejor', 50, 30, null, 9),
  ('gasto_hormiga_mensual', 'Gasto hormiga mensual', 'Σ gastos marcados hormiga', 'RD$', false, 'informativo', null, null, null, 10),
  ('variacion_gasto', 'Variación de gasto', '(Gasto mes / gasto mes anterior) - 1', '%', false, 'menor_mejor', 10, null, null, 11),
  ('promedio_movil_ingreso_gasto', 'Ingreso/gasto promedio móvil', 'Media 3, 6 y 12 meses', 'RD$', false, 'informativo', null, null, null, 12),
  ('progreso_metas', 'Progreso de metas', 'Acumulado / objetivo, por meta', '%', false, 'informativo', null, null, null, 13),
  ('intereses_pagados_acumulados', 'Intereses pagados acumulados', 'Σ porción interés de todos los pagos', 'RD$', false, 'informativo', null, null, null, 14);

-- Backbone de "cero números mágicos" (sección 1)
insert into parametros_catalogo (clave, etiqueta, descripcion, tipo_dato, valor_default, modulo, unidad) values
  ('gasto.umbral_hormiga', 'Umbral de gasto hormiga', 'Monto por debajo del cual se sugiere marcar un gasto como hormiga', 'numero', '500'::jsonb, 'gastos', 'RD$'),
  ('tarjeta.utilizacion.verde', 'Utilización de tarjeta — verde', 'Por debajo de este % la utilización se considera saludable', 'porcentaje', '30'::jsonb, 'tarjetas', '%'),
  ('tarjeta.utilizacion.amarillo', 'Utilización de tarjeta — amarillo', 'Por encima de este % la utilización se considera de riesgo', 'porcentaje', '50'::jsonb, 'tarjetas', '%'),
  ('fondo_emergencia.meses_cobertura.default', 'Meses de cobertura del fondo de emergencia', 'Meses de gasto base que el fondo de emergencia debe cubrir por defecto', 'numero', '6'::jsonb, 'fondo_emergencia', 'meses'),
  ('fondo_emergencia.meses_reposicion.default', 'Meses de reposición tras retiro', 'Plazo por defecto para reponer el fondo de emergencia tras un retiro', 'entero', '12'::jsonb, 'fondo_emergencia', 'meses'),
  ('presupuesto.incremental.n_meses.default', 'N meses del generador incremental', 'Cantidad de meses históricos usados para promediar el borrador incremental', 'entero', '3'::jsonb, 'presupuesto', 'meses'),
  ('presupuesto.sobres.semaforo.verde', 'Semáforo de sobres — verde', 'Por debajo de este % de ejecución, la categoría está en verde', 'porcentaje', '80'::jsonb, 'presupuesto', '%'),
  ('presupuesto.sobres.semaforo.amarillo', 'Semáforo de sobres — amarillo', 'Por encima de este % de ejecución, la categoría está en amarillo/rojo', 'porcentaje', '100'::jsonb, 'presupuesto', '%'),
  ('alertas.pago_prestamo_proximo.dias', 'Días de aviso: pago de préstamo próximo', 'Días antes de la fecha de cuota para disparar la alerta', 'entero', '3'::jsonb, 'alertas', 'días'),
  ('alertas.corte_tarjeta.dias', 'Días de aviso: corte de tarjeta', 'Días antes de la fecha de corte para disparar la alerta', 'entero', '2'::jsonb, 'alertas', 'días'),
  ('alertas.pago_tarjeta_vence.dias', 'Días de aviso: pago de tarjeta vence', 'Días antes de la fecha límite de pago para disparar la alerta', 'entero', '3'::jsonb, 'alertas', 'días'),
  ('alertas.gasto_inusual.k_desviaciones', 'Sensibilidad de gasto inusual', 'Multiplicador k de desviación estándar (μ + k·σ) para marcar un gasto como inusual', 'numero', '2'::jsonb, 'alertas', 'desviaciones'),
  ('alertas.suscripcion_por_vencer.dias', 'Días de aviso: suscripción por vencer', 'Días antes de la renovación para disparar la alerta', 'entero', '5'::jsonb, 'alertas', 'días'),
  ('alertas.conciliacion_pendiente.dias', 'Días sin conciliar antes de alertar', 'Días desde la última conciliación antes de marcar la cuenta como pendiente', 'entero', '35'::jsonb, 'alertas', 'días');
