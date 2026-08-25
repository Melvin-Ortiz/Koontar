/**
 * Tipos de dominio compartidos por la interfaz.
 *
 * Vivían en `demo-data.ts` porque nacieron junto a los datos de muestra de la
 * Fase 4. Los datos de muestra ya no existen —todas las pantallas leen de
 * Supabase— pero los tipos siguen siendo la forma real con la que los
 * componentes reciben los datos, así que se quedan; solo cambian de casa, que
 * es lo que impedía borrar el archivo de demo.
 *
 * Regla que se mantiene: todo lo monetario que venga de una columna NUMERIC
 * viaja como `string` exacto (ver `Movimiento.monto`). Los `number` que quedan
 * son de presentación agregada, calculados con Dinero.js antes de llegar aquí.
 */

import type { CodigoMoneda } from "./format";

export type Semaforo = "verde" | "amarillo" | "rojo";

// ── Movimientos ──────────────────────────────────────────────────────────

/** Los 5 tipos del documento maestro. Una transferencia interna nunca es gasto. */
export type TipoMovimiento =
  | "ingreso"
  | "gasto"
  | "transferencia_interna"
  | "pago_deuda"
  | "ajuste";

/**
 * Efecto contable mostrado en la fila expandible.
 *
 * NO es una columna: lo deriva `v_libro_movimientos` de la estructura del
 * movimiento (cuenta origen vs destino vs tarjeta). Almacenarlo lo
 * desincronizaría — ver PENDIENTES.md §1.C.
 */
export type MetodoPago = "debito" | "credito" | "efectivo" | "transferencia" | "digital";

export interface Movimiento {
  id: string;
  tipo: TipoMovimiento;
  fecha: string; // ISO con hora
  descripcion: string;
  categoria?: string;
  /** Fila hija de `categorias`; el movimiento solo guarda la hoja. */
  subcategoria?: string;
  categoriaIcono?: string;
  categoriaColor?: string; // token chart-N
  monto: string; // NUMERIC como string -- nunca number (regla del proyecto)
  moneda: CodigoMoneda;
  cuenta: string;
  cuentaTipo?: string; // tipo_cuenta real (efectivo|bancaria|...), no inferir por nombre
  cuentaMascara?: string; // últimos 4 dígitos de la cuenta
  cuentaDestino?: string;
  notas?: string;
  esHormiga?: boolean;
  esExtraordinario?: boolean;
  conciliado?: boolean;
  metodoPago?: MetodoPago;
  /** Derivada del mapeo configurable Categoría+Subcategoría → Etiqueta. */
  etiqueta?: string;
  /** Nombre del archivo adjunto en Storage; la URL firmada se resuelve al abrir. */
  adjunto?: string;
  /** Id de la plantilla recurrente que lo generó, si nació de una. */
  plantillaRecurrenteId?: string;
}

// ── Metas / objetivos de ahorro ──────────────────────────────────────────

export interface Aporte {
  id: string;
  fecha: string;
  monto: number;
  tipo: "mensual" | "adicional" | "retiro";
  nota?: string;
  cuenta?: string;
  metodoPago?: string;
}

export type PrioridadMeta = "alta" | "media" | "baja";

export type CategoriaMeta =
  | "vivienda"
  | "viaje"
  | "educacion"
  | "tecnologia"
  | "vehiculo"
  | "emergencia"
  | "salud"
  | "entretenimiento"
  | "ahorro"
  | "negocio"
  | "otro";

export interface Objetivo {
  id: string;
  nombre: string;
  tipo: "meta_compra" | "sinking_fund" | "fondo_emergencia" | "reto_ahorro";
  paraQue?: string;
  descripcion?: string;
  objetivo: number;
  acumulado: number;
  fechaObjetivo?: string;
  moneda: CodigoMoneda;
  color: string;
  icono: string;
  completada?: boolean;
  /** Id de la galería base, o data URL si el usuario subió la suya. */
  imagen?: string;
  categoria?: CategoriaMeta;
  prioridad?: PrioridadMeta;
  aportesMensuales?: number;
  incluirPatrimonio?: boolean;
  recordatorios?: boolean;
  aportes?: Aporte[];
  serieProgreso?: { mes: string; monto: number }[];
  /** Bolsillo virtual real donde se acumula el ahorro. */
  bolsilloNombre?: string;
}
