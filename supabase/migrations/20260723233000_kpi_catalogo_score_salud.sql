-- Fase 3 (cont.) — catálogo de KPIs: agrega el Score de Salud Financiera
-- Ref: documento-maestro-diseno.md 5.11, "Score de salud financiera".
--
-- El score compuesto (0-100, `calcularScoreSalud` en src/lib/kpi.ts) es
-- distinto de los 14 KPIs individuales sembrados en 0017_seed_data.sql, pero
-- el documento pide que "se guarde en cada cierre mensual → gráfico de
-- evolución de salud financiera" (5.11). En vez de crear una tabla o columna
-- nueva solo para el score, se reutiliza kpi_valores_snapshot (mismo patrón
-- que los demás KPIs) agregando su fila de catálogo — sección 1 del
-- documento: "cero números mágicos", todo KPI (incluido el compuesto) vive
-- en el catálogo, no en código.
insert into kpi_catalogo (codigo, nombre, formula_ref, unidad, es_estrella_mvp, direccion_semaforo, umbral_rojo_default, umbral_amarillo_default, peso_default, orden)
values ('score_salud', 'Score de salud financiera', 'Suma ponderada de dimensiones normalizadas (ahorro, deuda, fondo de emergencia, hormiga, presupuesto)', 'pts', false, 'mayor_mejor', 45, 80, null, 15);
