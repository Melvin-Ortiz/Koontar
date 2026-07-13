/**
 * Datos de demostración — contexto República Dominicana.
 *
 * Fase 4 (interfaz) se construye con estos datos para que las pantallas luzcan
 * completas y realistas. Su forma imita lo que devolverían las tablas y vistas
 * del esquema (Fase 3), de modo que Fase 5 sustituye la fuente por consultas a
 * Supabase sin rediseñar los componentes. Todos los montos son de presentación.
 */

import type { CodigoMoneda } from "./format";

export type Semaforo = "verde" | "amarillo" | "rojo";
export type TipoMovimiento =
  | "ingreso"
  | "gasto"
  | "transferencia_interna"
  | "pago_deuda"
  | "ajuste";

export interface Cuenta {
  id: string;
  nombre: string;
  tipo: "bancaria" | "efectivo" | "billetera_digital" | "bolsillo_virtual" | "inversion";
  banco?: string;
  moneda: CodigoMoneda;
  saldo: number;
  color: string; // token de gráfico, ej. "chart-1"
  esBolsillo?: boolean;
}

export interface Tarjeta {
  id: string;
  emisor: string;
  red: "visa" | "mastercard" | "amex";
  alias: string;
  limite: number;
  saldo: number;
  moneda: CodigoMoneda;
  diaCorte: number;
  diaPago: number;
  diasHastaCorte: number;
  color: string;
}

export interface Movimiento {
  id: string;
  tipo: TipoMovimiento;
  fecha: string; // ISO
  descripcion: string;
  categoria?: string;
  categoriaIcono?: string;
  monto: number;
  moneda: CodigoMoneda;
  cuenta: string;
  esHormiga?: boolean;
  esExtraordinario?: boolean;
  conciliado?: boolean;
}

export interface LineaPresupuesto {
  id: string;
  categoria: string;
  icono: string;
  presupuestado: number;
  gastado: number;
  macro: "necesidad" | "deseo" | "ahorro_deuda";
  rollover?: boolean;
}

export interface Objetivo {
  id: string;
  nombre: string;
  tipo: "meta_compra" | "sinking_fund" | "fondo_emergencia" | "reto_ahorro";
  paraQue?: string;
  objetivo: number;
  acumulado: number;
  fechaObjetivo?: string;
  moneda: CodigoMoneda;
  color: string;
  enRiesgo?: boolean;
}

export interface Deuda {
  id: string;
  nombre: string;
  tipo: "tarjeta_credito" | "prestamo_personal" | "prestamo_vehicular" | "hipoteca" | "prestamo_informal";
  acreedor: string;
  saldo: number;
  original: number;
  tasaAnual: number; // TEA %, presentación
  cuota?: number;
  moneda: CodigoMoneda;
}

export interface KpiValor {
  codigo: string;
  nombre: string;
  valor: number;
  formato: "money" | "porcentaje" | "meses" | "ratio";
  semaforo: Semaforo;
  descripcion: string;
  tendencia?: number; // variación vs mes anterior (puntos o %)
  estrella: boolean;
}

// ── Espacio ──────────────────────────────────────────────────────────────
export const espacio = {
  nombre: "Finanzas de Melvin",
  monedaBase: "DOP" as CodigoMoneda,
  usuario: "Melvin Ortiz",
  inicial: "M",
};

// ── Cuentas ──────────────────────────────────────────────────────────────
export const cuentas: Cuenta[] = [
  { id: "c1", nombre: "Cuenta Nómina", tipo: "bancaria", banco: "Banco Popular", moneda: "DOP", saldo: 48500, color: "chart-1" },
  { id: "c2", nombre: "Ahorros", tipo: "bancaria", banco: "Banreservas", moneda: "DOP", saldo: 125000, color: "chart-2" },
  { id: "c3", nombre: "Efectivo", tipo: "efectivo", moneda: "DOP", saldo: 3200, color: "chart-4" },
  { id: "c4", nombre: "Wise", tipo: "billetera_digital", banco: "Wise", moneda: "USD", saldo: 340, color: "chart-6" },
  { id: "c5", nombre: "Fondo de emergencia", tipo: "bolsillo_virtual", banco: "Banreservas", moneda: "DOP", saldo: 96000, color: "chart-3", esBolsillo: true },
];

// ── Tarjetas ─────────────────────────────────────────────────────────────
export const tarjetas: Tarjeta[] = [
  { id: "t1", emisor: "Banco Popular", red: "visa", alias: "Visa Nómina", limite: 150000, saldo: 41200, moneda: "DOP", diaCorte: 15, diaPago: 5, diasHastaCorte: 3, color: "chart-1" },
  { id: "t2", emisor: "BHD", red: "mastercard", alias: "MC Clásica", limite: 80000, saldo: 52000, moneda: "DOP", diaCorte: 28, diaPago: 18, diasHastaCorte: 16, color: "chart-5" },
];

// ── Movimientos recientes ────────────────────────────────────────────────
export const movimientos: Movimiento[] = [
  { id: "m1", tipo: "ingreso", fecha: "2026-07-12T09:00:00Z", descripcion: "Salario quincena", categoria: "Salario", categoriaIcono: "Wallet", monto: 45000, moneda: "DOP", cuenta: "Cuenta Nómina", conciliado: true },
  { id: "m2", tipo: "gasto", fecha: "2026-07-12T13:20:00Z", descripcion: "Supermercado Nacional", categoria: "Supermercado", categoriaIcono: "ShoppingCart", monto: 4380, moneda: "DOP", cuenta: "Visa Nómina" },
  { id: "m3", tipo: "gasto", fecha: "2026-07-11T19:45:00Z", descripcion: "Delivery — PedidosYa", categoria: "Restaurantes", categoriaIcono: "UtensilsCrossed", monto: 720, moneda: "DOP", cuenta: "Visa Nómina", esHormiga: true },
  { id: "m4", tipo: "transferencia_interna", fecha: "2026-07-11T08:00:00Z", descripcion: "Aporte fondo de emergencia", monto: 5000, moneda: "DOP", cuenta: "Ahorros → Fondo de emergencia" },
  { id: "m5", tipo: "gasto", fecha: "2026-07-10T07:30:00Z", descripcion: "Gasolina", categoria: "Transporte", categoriaIcono: "Fuel", monto: 2500, moneda: "DOP", cuenta: "Cuenta Nómina" },
  { id: "m6", tipo: "gasto", fecha: "2026-07-09T21:00:00Z", descripcion: "Netflix", categoria: "Entretenimiento", categoriaIcono: "Clapperboard", monto: 649, moneda: "DOP", cuenta: "Visa Nómina", esHormiga: true },
  { id: "m7", tipo: "pago_deuda", fecha: "2026-07-08T10:15:00Z", descripcion: "Pago préstamo vehículo", categoria: "Deudas", categoriaIcono: "Car", monto: 18500, moneda: "DOP", cuenta: "Cuenta Nómina" },
  { id: "m8", tipo: "gasto", fecha: "2026-07-07T16:40:00Z", descripcion: "Farmacia Carol", categoria: "Salud", categoriaIcono: "HeartPulse", monto: 1240, moneda: "DOP", cuenta: "Efectivo" },
  { id: "m9", tipo: "gasto", fecha: "2026-07-06T12:10:00Z", descripcion: "Café + medialuna", categoria: "Restaurantes", categoriaIcono: "Coffee", monto: 285, moneda: "DOP", cuenta: "Efectivo", esHormiga: true },
  { id: "m10", tipo: "gasto", fecha: "2026-07-05T11:00:00Z", descripcion: "Reparación aire acondicionado", categoria: "Vivienda", categoriaIcono: "Wrench", monto: 8500, moneda: "DOP", cuenta: "Ahorros", esExtraordinario: true },
  { id: "m11", tipo: "gasto", fecha: "2026-07-04T18:20:00Z", descripcion: "Colegio — mensualidad", categoria: "Educación", categoriaIcono: "GraduationCap", monto: 12000, moneda: "DOP", cuenta: "Cuenta Nómina" },
  { id: "m12", tipo: "gasto", fecha: "2026-07-03T14:00:00Z", descripcion: "Factura EDESUR", categoria: "Servicios", categoriaIcono: "Zap", monto: 3850, moneda: "DOP", cuenta: "Cuenta Nómina" },
];

// ── Gasto por categoría (mes actual) ─────────────────────────────────────
export const gastoPorCategoria = [
  { categoria: "Vivienda", monto: 26500, color: "chart-1" },
  { categoria: "Educación", monto: 12000, color: "chart-2" },
  { categoria: "Supermercado", monto: 9800, color: "chart-3" },
  { categoria: "Transporte", monto: 6200, color: "chart-4" },
  { categoria: "Servicios", monto: 5100, color: "chart-6" },
  { categoria: "Restaurantes", monto: 4300, color: "chart-5" },
  { categoria: "Salud", monto: 2900, color: "chart-7" },
  { categoria: "Otros", monto: 3400, color: "chart-8" },
];

// ── Presupuesto del mes ──────────────────────────────────────────────────
export const presupuesto = {
  periodo: "julio 2026",
  ingresoEstimado: 92000,
  asignado: 88500,
  lineas: [
    { id: "p1", categoria: "Vivienda", icono: "Home", presupuestado: 28000, gastado: 26500, macro: "necesidad" },
    { id: "p2", categoria: "Educación", icono: "GraduationCap", presupuestado: 12000, gastado: 12000, macro: "necesidad" },
    { id: "p3", categoria: "Supermercado", icono: "ShoppingCart", presupuestado: 11000, gastado: 9800, macro: "necesidad" },
    { id: "p4", categoria: "Transporte", icono: "Fuel", presupuestado: 6000, gastado: 6200, macro: "necesidad" },
    { id: "p5", categoria: "Servicios", icono: "Zap", presupuestado: 5500, gastado: 5100, macro: "necesidad" },
    { id: "p6", categoria: "Restaurantes", icono: "UtensilsCrossed", presupuestado: 4000, gastado: 4300, macro: "deseo" },
    { id: "p7", categoria: "Entretenimiento", icono: "Clapperboard", presupuestado: 3000, gastado: 1850, macro: "deseo" },
    { id: "p8", categoria: "Salud", icono: "HeartPulse", presupuestado: 4000, gastado: 2900, macro: "necesidad" },
    { id: "p9", categoria: "Ahorro y metas", icono: "Target", presupuestado: 15000, gastado: 15000, macro: "ahorro_deuda" },
  ] as LineaPresupuesto[],
};

// ── Metas y objetivos ────────────────────────────────────────────────────
export const objetivos: Objetivo[] = [
  { id: "o1", nombre: "Fondo de emergencia", tipo: "fondo_emergencia", paraQue: "6 meses de gastos esenciales", objetivo: 165000, acumulado: 96000, moneda: "DOP", color: "chart-3" },
  { id: "o2", nombre: "Viaje a Punta Cana", tipo: "meta_compra", paraQue: "Aniversario en diciembre", objetivo: 60000, acumulado: 38500, fechaObjetivo: "2026-12-15", moneda: "DOP", color: "chart-6" },
  { id: "o3", nombre: "Inicial apartamento", tipo: "meta_compra", paraQue: "Entrada 20% en 3 años", objetivo: 900000, acumulado: 215000, fechaObjetivo: "2029-06-01", moneda: "DOP", color: "chart-2" },
  { id: "o4", nombre: "Seguro del carro", tipo: "sinking_fund", paraQue: "Renovación anual de póliza", objetivo: 42000, acumulado: 17500, fechaObjetivo: "2027-02-01", moneda: "DOP", color: "chart-1" },
  { id: "o5", nombre: "Reto 52 semanas", tipo: "reto_ahorro", paraQue: "Regalos de fin de año", objetivo: 68900, acumulado: 21400, fechaObjetivo: "2026-12-31", moneda: "DOP", color: "chart-7", enRiesgo: true },
];

// ── Deudas ───────────────────────────────────────────────────────────────
export const deudas: Deuda[] = [
  { id: "d1", nombre: "Préstamo vehículo", tipo: "prestamo_vehicular", acreedor: "Banreservas", saldo: 385000, original: 720000, tasaAnual: 16.5, cuota: 18500, moneda: "DOP" },
  { id: "d2", nombre: "Tarjeta BHD", tipo: "tarjeta_credito", acreedor: "BHD", saldo: 52000, original: 52000, tasaAnual: 58.9, moneda: "DOP" },
  { id: "d3", nombre: "Tarjeta Popular", tipo: "tarjeta_credito", acreedor: "Banco Popular", saldo: 41200, original: 41200, tasaAnual: 54.2, moneda: "DOP" },
];

// ── Serie de patrimonio (últimos 12 cierres) ─────────────────────────────
// Diciembre sube por la regalía pascual; enero cae por gastos navideños
// cargados a tarjeta — estacionalidad dominicana visible (5.12).
export const patrimonioSerie = [
  { mes: "ago", activos: 845000, pasivos: 480000 },
  { mes: "sep", activos: 852000, pasivos: 478000 },
  { mes: "oct", activos: 861000, pasivos: 476000 },
  { mes: "nov", activos: 869000, pasivos: 475000 },
  { mes: "dic", activos: 890000, pasivos: 470000 },
  { mes: "ene", activos: 884000, pasivos: 486000 },
  { mes: "feb", activos: 898000, pasivos: 483000 },
  { mes: "mar", activos: 908000, pasivos: 480000 },
  { mes: "abr", activos: 915000, pasivos: 478000 },
  { mes: "may", activos: 925000, pasivos: 479000 },
  { mes: "jun", activos: 931000, pasivos: 481000 },
  { mes: "jul", activos: 938000, pasivos: 478200 },
].map((p) => ({ ...p, neto: p.activos - p.pasivos }));

// ── KPIs ─────────────────────────────────────────────────────────────────
export const kpis: KpiValor[] = [
  { codigo: "balance_mes", nombre: "Balance del mes", valor: 14700, formato: "money", semaforo: "verde", descripcion: "Ingresos menos gastos de julio", tendencia: 8, estrella: true },
  { codigo: "tasa_ahorro", nombre: "Tasa de ahorro", valor: 21, formato: "porcentaje", semaforo: "verde", descripcion: "Del ingreso que no consumiste", tendencia: 3, estrella: true },
  { codigo: "cobertura_fe", nombre: "Fondo de emergencia", valor: 3.5, formato: "meses", semaforo: "amarillo", descripcion: "Meses que cubre tu fondo", tendencia: 0.4, estrella: true },
  { codigo: "utilizacion", nombre: "Utilización de crédito", valor: 40, formato: "porcentaje", semaforo: "amarillo", descripcion: "De tu crédito disponible en uso", tendencia: -5, estrella: true },
  { codigo: "dti", nombre: "Carga de deuda (DTI)", valor: 27, formato: "porcentaje", semaforo: "verde", descripcion: "Del ingreso comprometido en cuotas", tendencia: -2, estrella: true },
  { codigo: "patrimonio", nombre: "Patrimonio neto", valor: 459800, formato: "money", semaforo: "verde", descripcion: "Activos menos pasivos", tendencia: 12, estrella: true },
  { codigo: "ejecucion_presupuesto", nombre: "Ejecución de presupuesto", valor: 92, formato: "porcentaje", semaforo: "amarillo", descripcion: "Del plan del mes ejecutado", tendencia: 4, estrella: true },
];

// ── Totales derivados para el encabezado ─────────────────────────────────
export const resumen = {
  patrimonioNeto: 459800,
  liquidezTotal: 273040, // suma de cuentas líquidas convertidas a DOP
  deudaTotal: 478200,
  gastoHormigaMes: 3980,
  disponibleGastar: 22300, // "¿cuánto te queda para gastar?" — Modo Simple
};
