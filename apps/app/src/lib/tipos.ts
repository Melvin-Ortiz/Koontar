// Tipos de las filas y lecturas del servidor (supabase/migrations). Los importes son texto.
import type { Fecha, TextoMonto } from '@koontar/core';

export type Vista = 'sencilla' | 'completa';

export type Perfil = {
  usuario_id: string;
  nombre: string | null;
  vista: Vista;
  tema: 'sistema' | 'claro' | 'oscuro';
  letra_facil: boolean;
  ocultar_montos: boolean;
  espacio_activo: string | null;
  hora_avisos: number;
  silencio_desde: number | null;
  silencio_hasta: number | null;
  avisos_sin_montos: boolean;
  recordatorio_diario: boolean;
  borrar_desde: string | null;
  /** Su foto (un data:image pequeño) o la clave de un avatar. Sin nada, van sus iniciales. */
  avatar?: string | null;
};

export type Espacio = {
  id: string;
  nombre: string;
  pais: string;
  moneda_base: string;
  zona_horaria: string;
  frecuencia_cobro: 'semanal' | 'quincenal' | 'mensual' | 'irregular';
  dias_cobro: number[];
  proximo_cobro: Fecha | null;
  metodo_presupuesto: 'sencillo' | 'categorias' | 'base_cero';
  salario_mensual: TextoMonto | null;
  /** Lo que dijo que quería lograr al registrarse: ordena los primeros pasos. */
  objetivo?: 'controlar' | 'ahorrar' | 'deudas' | 'todo' | null;
  /** Pone sola la tasa del Banco Central. Falta si el servidor es de antes. */
  tasa_automatica?: boolean;
};

export type TipoCuenta =
  | 'efectivo'
  | 'banco'
  | 'ahorro'
  | 'tarjeta'
  | 'prestamo'
  | 'certificado'
  | 'inversion'
  | 'bien'
  | 'otra_deuda'
  | 'san'
  | 'por_cobrar';

export type Cuenta = {
  id: string;
  espacio_id: string;
  nombre: string;
  tipo: TipoCuenta;
  moneda: string;
  institucion_id: string | null;
  principal: boolean;
  disponible: boolean;
  orden: number;
  limite_credito: TextoMonto | null;
  dia_corte: number | null;
  dia_pago: number | null;
  pago_minimo_pct: string | null;
  tasa_anual: string | null;
  monto_original: TextoMonto | null;
  plazo_meses: number | null;
  cuota: TextoMonto | null;
  fecha_inicio: Fecha | null;
  informal: boolean;
  redito_pct: string | null;
  fecha_vencimiento: Fecha | null;
  retencion_pct: string | null;
  prestamo_id: string | null;
  /** El lado en otra moneda de una tarjeta apunta a la principal. Falta en servidores de antes. */
  tarjeta_id?: string | null;
  nota: string | null;
  archivada_en: string | null;
};

export type Saldo = {
  cuenta_id: string;
  tipo: TipoCuenta;
  moneda: string;
  disponible: boolean;
  archivada: boolean;
  /** Lo que hay hoy: lo fechado de mañana en adelante no cuenta. */
  saldo: TextoMonto;
  valor: TextoMonto;
  valor_base: TextoMonto | null;
  tasa: string | null;
  /** Lo ya guardado con fecha futura, con signo. */
  programado: TextoMonto;
};

export type CuentaConSaldo = Cuenta & {
  saldo: TextoMonto;
  programado?: TextoMonto;
  valor: TextoMonto;
  valor_base: TextoMonto | null;
};

export type Categoria = {
  id: string;
  espacio_id: string;
  padre_id: string | null;
  nombre: string;
  tipo: 'gasto' | 'ingreso';
  grupo: 'fijo' | 'flexible' | 'ahorro' | null;
  icono: string;
  orden: number;
  sistema: 'intereses' | 'ajuste' | 'sin_categoria' | null;
  archivada_en: string | null;
};

export type TipoMovimiento =
  'gasto' | 'ingreso' | 'transferencia' | 'pago_deuda' | 'ajuste' | 'apertura';

export type MovimientoFila = {
  id: string;
  tipo: TipoMovimiento;
  fecha: Fecha;
  descripcion: string | null;
  comercio: string | null;
  nota: string | null;
  estado: 'confirmado' | 'por_confirmar';
  creado_en: string;
  borrado_en: string | null;
  recurrente_id: string | null;
  partidas: { cuenta_id: string; importe: TextoMonto; importe_base: TextoMonto }[];
  categorias: { categoria_id: string; importe_base: TextoMonto }[];
  etiquetas: string[];
  /** Lo que decía el recibo, si no era en la moneda de la cuenta. */
  moneda_original?: string | null;
  monto_original?: TextoMonto | null;
  viaje_id?: string | null;
};

export type Viaje = {
  id: string;
  nombre: string;
  moneda: string;
  /** En la moneda del destino, como todo lo gastado. */
  presupuesto: TextoMonto | null;
  desde: Fecha;
  hasta: Fecha;
  gastado: TextoMonto;
  gastado_base: TextoMonto;
  gastado_hoy: TextoMonto;
  gastos: number;
  sin_tasa: number;
  categorias: { categoria_id: string; total: TextoMonto }[];
};

export type PaginaMovimientos = {
  filas: MovimientoFila[];
  hay_mas: boolean;
  dias: Record<Fecha, { ingresos: TextoMonto; gastos: TextoMonto }>;
};

export type Resumen = {
  desde: Fecha;
  hasta: Fecha;
  moneda: string;
  ingresos: TextoMonto;
  gastos: TextoMonto;
  neto: TextoMonto;
  fijos: TextoMonto;
  flexibles: TextoMonto;
  categorias: {
    categoria_id: string;
    padre_id: string | null;
    tipo: 'gasto' | 'ingreso';
    total: TextoMonto;
    cantidad: number;
  }[];
  movimientos: number;
  por_confirmar: number;
};

export type Evento = {
  fecha: Fecha;
  tipo:
    | 'cobro'
    | 'recurrente'
    | 'corte_tarjeta'
    | 'pago_tarjeta'
    | 'cuota_prestamo'
    | 'cuota_san'
    | 'turno_san'
    | 'meta'
    | 'vence_certificado'
    /** Un movimiento ya guardado con fecha de mañana en adelante. */
    | 'programado'
    /** Un pago que llegó y espera un sí: aún no toca el saldo. */
    | 'por_confirmar';
  titulo: string;
  monto: TextoMonto | null;
  moneda: string;
  ref_id: string | null;
};

export type Inicio = {
  hoy: Fecha;
  moneda: string;
  saldo_disponible: TextoMonto;
  apartado_metas: TextoMonto;
  comprometido: TextoMonto;
  disponible: TextoMonto;
  proximo_cobro: Fecha | null;
  dias_hasta_cobro: number | null;
  por_dia: TextoMonto | null;
  mes: Resumen;
  proximos: Evento[];
  metas: {
    id: string;
    nombre: string;
    objetivo: TextoMonto;
    icono: string;
    apartado: TextoMonto;
    fecha_objetivo: Fecha | null;
  }[];
  por_confirmar: number;
  tiene_movimientos: boolean;
};

export type Meta = {
  id: string;
  espacio_id: string;
  nombre: string;
  tipo: 'general' | 'emergencia' | 'anual';
  objetivo: TextoMonto;
  fecha_objetivo: Fecha | null;
  cuenta_id: string | null;
  icono: string;
  destacada: boolean;
  orden: number;
  completada_en: string | null;
  archivada_en: string | null;
  creado_en: string;
  /** Apartar solo: cuánto, cada cuánto, el día del mes y la próxima vez. Vacío si está apagado. */
  aparta_monto?: TextoMonto | null;
  aparta_cada?: 'semanal' | 'quincenal' | 'mensual' | null;
  aparta_dia?: number | null;
  aparta_proxima?: Fecha | null;
  apartado: TextoMonto;
};

export type LineaPresupuesto = {
  categoria_id: string;
  padre_id: string | null;
  grupo: Categoria['grupo'];
  planificado: TextoMonto;
  arrastre: TextoMonto;
  tiene_arrastre: boolean;
  /** Gastado hasta hoy. */
  gastado: TextoMonto;
  /** Ya guardado con fecha de este mes que no ha llegado; `disponible` lo descuenta. */
  programado?: TextoMonto;
  disponible: TextoMonto;
};

export type PresupuestoMes = {
  periodo: Fecha;
  metodo: Espacio['metodo_presupuesto'];
  ingresos: TextoMonto;
  gastos: TextoMonto;
  ingreso_esperado: TextoMonto | null;
  reparto: { fijos: number; flexibles: number; metas: number } | null;
  planificado: TextoMonto;
  por_asignar: TextoMonto;
  lineas: LineaPresupuesto[];
};

export type EstadoTarjeta = {
  configurada: boolean;
  saldo: TextoMonto;
  deuda: TextoMonto;
  limite: TextoMonto | null;
  disponible?: TextoMonto | null;
  ultimo_corte?: Fecha;
  proximo_corte?: Fecha;
  fecha_limite?: Fecha | null;
  deuda_al_corte?: TextoMonto;
  pago_sin_intereses?: TextoMonto;
  pago_minimo?: TextoMonto;
  tasa_anual?: string | null;
  /** Se agregó después del último corte: aún no se sabe cuánto quedó al corte. */
  sin_corte?: boolean;
  /** Las cifras vienen del estado del banco, no de una cuenta de Koontar. */
  del_banco?: boolean;
};

export type San = {
  id: string;
  espacio_id: string;
  nombre: string;
  cuota: TextoMonto;
  frecuencia: 'semanal' | 'quincenal' | 'mensual';
  fecha_inicio: Fecha;
  participantes: number;
  mi_turno: number | null;
  organizo: boolean;
  cuenta_id: string;
  recibido_en: Fecha | null;
  terminado_en: string | null;
  /** La ronda que se queda quien organiza. Falta en una base sin la columna. */
  ronda_extra?: 'primera' | 'ultima' | null;
  extra_movimiento_id?: string | null;
  /** Ya había cobrado esa ronda antes de anotar el SAN aquí. */
  extra_cobrada_en?: string | null;
};

export type Aviso = {
  id: string;
  tipo: string;
  titulo: string;
  cuerpo: string;
  ruta: string | null;
  fecha: Fecha;
  leido_en: string | null;
  creado_en: string;
};

export type Recurrente = {
  id: string;
  tipo: 'gasto' | 'ingreso' | 'transferencia' | 'pago_deuda';
  descripcion: string;
  monto: TextoMonto;
  cuenta_id: string;
  cuenta_destino_id: string | null;
  categoria_id: string | null;
  frecuencia: 'semanal' | 'quincenal' | 'mensual' | 'anual';
  proxima_fecha: Fecha;
  /** El día del mes en que toca: en febrero, uno del 31 cae el 28 y en marzo vuelve al 31. */
  dia?: number | null;
  hasta: Fecha | null;
  activo: boolean;
};

export type Favorito = {
  id: string;
  nombre: string;
  tipo: 'gasto' | 'ingreso';
  monto: TextoMonto | null;
  categoria_id: string;
  cuenta_id: string | null;
  orden: number;
};

export type Etiqueta = { id: string; nombre: string };
