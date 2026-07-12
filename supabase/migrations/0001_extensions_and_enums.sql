-- Fase 3 — Modelo de Datos — Koontar
-- Extensiones y tipos enumerados usados en todo el esquema.
-- Ref: documento-maestro-diseno.md, secciones 5.1–5.19, 6, 7.3.

create extension if not exists pgcrypto;

-- 5.19 — soft delete universal: todo registro de usuario lleva estado.
create type estado_registro as enum ('activo', 'anulado', 'archivado');

-- 7.3.2 — rol dentro de un espacio (RLS vía espacio_id, no user_id suelto).
create type rol_miembro as enum ('propietario', 'miembro');

-- 5.8.1 — tipos de cuenta. bolsillo_virtual es una cuenta autorreferenciada.
create type tipo_cuenta as enum (
  'bancaria', 'efectivo', 'billetera_digital', 'bolsillo_virtual', 'inversion'
);

-- 5.1.2 — los 5 tipos de movimiento de primera clase. Regla crítica del sistema:
-- transferencia_interna y la porción de capital de pago_deuda NUNCA son gasto.
create type tipo_movimiento as enum (
  'ingreso', 'gasto', 'transferencia_interna', 'pago_deuda', 'ajuste'
);

-- 5.1.3 — clasificación de gasto (excluyente). hormiga/extraordinario son
-- marcas booleanas independientes, no entran en este enum (ver NOTAS-FASE-3).
create type clasificacion_gasto as enum ('fijo', 'variable');

-- 5.2.8 — periodicidad del motor de presupuesto (quincenal es clave en RD).
create type periodo_presupuesto as enum ('semanal', 'quincenal', 'mensual');

-- 5.2 — cada línea de presupuesto se asigna en monto fijo o en % del ingreso.
create type modo_asignacion as enum ('monto_fijo', 'porcentaje');

-- 5.6.4 / 6.3 — una sola entidad "objetivo de ahorro", 4 variantes de comportamiento.
create type tipo_objetivo_ahorro as enum (
  'meta_compra', 'sinking_fund', 'fondo_emergencia', 'reto_ahorro'
);

-- 5.7.1 — base de cálculo del fondo de emergencia.
create type base_calculo_fe as enum ('fijos', 'esenciales', 'totales');

-- 5.3 — plantillas de reto de ahorro.
create type reto_tipo as enum ('semana_52', 'centavo_diario', 'no_spend');
create type reto_orden as enum ('normal', 'invertido', 'aleatorio');

-- 5.4.1 — tipos de deuda soportados.
create type tipo_deuda as enum (
  'tarjeta_credito', 'prestamo_personal', 'prestamo_vehicular',
  'hipoteca', 'prestamo_informal', 'servicios'
);

-- 5.4.2 — la tasa siempre se guarda con su tipo y capitalización (trampa de tasas).
create type tasa_tipo as enum ('nominal', 'efectiva');
create type tasa_capitalizacion as enum ('mensual', 'trimestral', 'semestral', 'anual');

-- 5.4.3 — "es un if, no un módulo": un solo campo discriminador en `deudas`.
create type sistema_amortizacion as enum ('frances', 'aleman', 'americano');

-- 5.4.3 — motivo por el que se generó una versión de tabla de amortización.
-- Las versiones nunca se sobrescriben (soft-delete universal aplicado aquí).
create type motivo_generacion_amortizacion as enum (
  'inicial', 'abono_reduce_plazo', 'abono_reduce_cuota', 'refinanciamiento'
);
create type efecto_abono as enum ('reducir_plazo', 'reducir_cuota');

-- 5.5.1 — red de la tarjeta (informativo, no afecta cálculo).
create type red_tarjeta as enum ('visa', 'mastercard', 'amex', 'otro');

-- 5.9.1 — catálogo de clases de activo de inversión.
create type clase_activo as enum (
  'renta_fija_bancaria', 'renta_fija_mercado', 'fondos',
  'renta_variable', 'cripto', 'bienes_raices', 'otros'
);

-- 5.9.2 — tipos de operación sobre un activo de inversión.
create type tipo_operacion_inversion as enum (
  'compra', 'venta', 'dividendo', 'aporte', 'retiro', 'comision'
);

-- 5.2.7 — macro-categoría para las plantillas porcentuales (50/30/20 y variantes).
create type macro_categoria as enum ('necesidad', 'deseo', 'ahorro_deuda');
create type tipo_categoria as enum ('ingreso', 'gasto');

-- 5.11 — dirección de interpretación del semáforo de un KPI.
create type direccion_semaforo as enum ('mayor_mejor', 'menor_mejor', 'informativo');

-- 1. Visión — "cero números mágicos": tipo de dato del valor de un parámetro.
create type tipo_dato_parametro as enum ('numero', 'porcentaje', 'entero', 'texto', 'booleano');

-- 5.19 — cierre mensual: un periodo abierto o cerrado (reapertura explícita).
create type estado_periodo_cierre as enum ('abierto', 'cerrado');

-- 5.19 — bitácora de cambios: qué operación generó la entrada de auditoría.
create type operacion_bitacora as enum ('update', 'anular', 'archivar', 'reabrir');
