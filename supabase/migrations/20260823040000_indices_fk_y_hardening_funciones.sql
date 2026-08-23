-- Salud de base de datos previa a producción.
-- Hallazgos medidos el 2026-08-23 (ver DESIGN-produccion-v1.md §0):
--   · 39 claves foráneas sin índice de respaldo.
--   · 2 funciones SECURITY DEFINER sin `search_path` fijo.
--
-- Ambos son correcciones sin cambio de comportamiento:
--   · Los índices solo evitan scans; ninguna consulta cambia de resultado.
--   · `ALTER FUNCTION ... SET search_path` no toca el cuerpo de la función,
--     solo blinda la resolución de nombres contra un schema hostil en el path
--     (la función corre con los privilegios del dueño, así que sin esto un
--     schema temporal del atacante podría interponer un objeto homónimo).

-- ---------------------------------------------------------------------------
-- 1. Índices de claves foráneas
-- ---------------------------------------------------------------------------
-- Sin índice, cada DELETE/UPDATE sobre la tabla padre obliga a un scan
-- secuencial de la hija para validar la FK, y todo JOIN por esa columna
-- escanea. Hoy las tablas están casi vacías y no se nota; con un usuario real
-- de 2.000 movimientos, `movimientos.deuda_id` y `movimientos.tarjeta_id` son
-- los primeros en doler.

create index if not exists idx_activos_inversion_cuenta_id on public.activos_inversion ("cuenta_id");
create index if not exists idx_activos_inversion_moneda_id on public.activos_inversion ("moneda_id");
create index if not exists idx_bienes_uso_deuda_vinculada_id on public.bienes_uso ("deuda_vinculada_id");
create index if not exists idx_bitacora_cambios_usuario_id on public.bitacora_cambios ("usuario_id");
create index if not exists idx_categoria_plantilla_categoria_padre_id on public.categoria_plantilla ("categoria_padre_id");
create index if not exists idx_categorias_categoria_padre_id on public.categorias ("categoria_padre_id");
create index if not exists idx_categorias_plantilla_origen_id on public.categorias ("plantilla_origen_id");
create index if not exists idx_cuentas_banco_id on public.cuentas ("banco_id");
create index if not exists idx_cuentas_categoria_vinculada_id on public.cuentas ("categoria_vinculada_id");
create index if not exists idx_cuentas_moneda_id on public.cuentas ("moneda_id");
create index if not exists idx_cuentas_objetivo_vinculado_id on public.cuentas ("objetivo_vinculado_id");
create index if not exists idx_deuda_abonos_capital_deuda_id on public.deuda_abonos_capital ("deuda_id");
create index if not exists idx_deuda_abonos_capital_movimiento_id on public.deuda_abonos_capital ("movimiento_id");
create index if not exists idx_deuda_abonos_capital_version_resultante_id on public.deuda_abonos_capital ("version_resultante_id");
create index if not exists idx_deuda_amortizacion_cuotas_movimiento_id on public.deuda_amortizacion_cuotas ("movimiento_id");
create index if not exists idx_deudas_activo_vinculado_id on public.deudas ("activo_vinculado_id");
create index if not exists idx_deudas_moneda_id on public.deudas ("moneda_id");
create index if not exists idx_espacios_moneda_base_id on public.espacios ("moneda_base_id");
create index if not exists idx_etiquetas_por_categoria_categoria_id on public.etiquetas_por_categoria ("categoria_id");
create index if not exists idx_inversion_operaciones_movimiento_id on public.inversion_operaciones ("movimiento_id");
create index if not exists idx_kpi_parametros_espacio_kpi_codigo on public.kpi_parametros_espacio ("kpi_codigo");
create index if not exists idx_kpi_valores_snapshot_cierre_mensual_id on public.kpi_valores_snapshot ("cierre_mensual_id");
create index if not exists idx_kpi_valores_snapshot_kpi_codigo on public.kpi_valores_snapshot ("kpi_codigo");
create index if not exists idx_movimientos_deuda_id on public.movimientos ("deuda_id");
create index if not exists idx_movimientos_tarjeta_id on public.movimientos ("tarjeta_id");
create index if not exists idx_objetivo_ahorro_retiros_movimiento_id on public.objetivo_ahorro_retiros ("movimiento_id");
create index if not exists idx_objetivo_ahorro_retiros_objetivo_ahorro_id on public.objetivo_ahorro_retiros ("objetivo_ahorro_id");
create index if not exists idx_objetivos_ahorro_bolsillo_cuenta_id on public.objetivos_ahorro ("bolsillo_cuenta_id");
create index if not exists idx_parametros_espacio_parametro_clave on public.parametros_espacio ("parametro_clave");
create index if not exists idx_patrimonio_snapshots_cierre_mensual_id on public.patrimonio_snapshots ("cierre_mensual_id");
create index if not exists idx_plantillas_porcentuales_espacio_id on public.plantillas_porcentuales ("espacio_id");
create index if not exists idx_presupuesto_lineas_categoria_id on public.presupuesto_lineas ("categoria_id");
create index if not exists idx_presupuesto_lineas_objetivo_ahorro_id on public.presupuesto_lineas ("objetivo_ahorro_id");
create index if not exists idx_presupuestos_plantilla_porcentual_id on public.presupuestos ("plantilla_porcentual_id");
create index if not exists idx_recomendaciones_espacio_id on public.recomendaciones ("espacio_id");
create index if not exists idx_san_turnos_movimiento_id on public.san_turnos ("movimiento_id");
create index if not exists idx_sanes_cuenta_para_cuotas_id on public.sanes ("cuenta_para_cuotas_id");
create index if not exists idx_tasas_cambio_moneda_destino_id on public.tasas_cambio ("moneda_destino_id");
create index if not exists idx_tasas_cambio_moneda_origen_id on public.tasas_cambio ("moneda_origen_id");

-- ---------------------------------------------------------------------------
-- 2. `search_path` fijo en las funciones SECURITY DEFINER
-- ---------------------------------------------------------------------------
-- `pg_temp` va al final a propósito: es el schema que un usuario sin
-- privilegios sí puede escribir, así que debe ser el último en consultarse.

alter function public.completar_onboarding_inicial(
  uuid, text, text, text, text, text, text, text, text, uuid, numeric
) set search_path = public, pg_temp;

alter function public.sembrar_subcategorias_espacio(uuid)
  set search_path = public, pg_temp;

-- ---------------------------------------------------------------------------
-- 3. Estadísticas del planificador
-- ---------------------------------------------------------------------------
-- Tras el restore del proyecto, `pg_stat_user_tables.n_live_tup` quedó en 0
-- para las 41 tablas: el planificador está eligiendo planes a ciegas.
analyze;
