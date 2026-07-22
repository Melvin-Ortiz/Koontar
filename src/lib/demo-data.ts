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

// ── Espacio y usuario ────────────────────────────────────────────────────
export const espacio = {
  nombre: "Finanzas personales",
  monedaBase: "DOP" as CodigoMoneda,
  usuario: "Melvin Ortiz",
  email: "melvin@koontar.com",
  inicial: "M",
};

// ── Score de salud financiera (5.11) ─────────────────────────────────────
export const saludFinanciera = {
  score: 82,
  etiqueta: "Excelente",
  mensaje: "Vas por buen camino",
  deltaVsMesAnterior: 12,
  serie: [58, 64, 61, 68, 73, 70, 74, 78, 76, 79, 81, 82],
};

// ── Cuentas ──────────────────────────────────────────────────────────────
export interface Cuenta {
  id: string;
  nombre: string;
  tipo: "bancaria" | "efectivo" | "billetera_digital" | "bolsillo_virtual" | "inversion";
  banco?: string;
  mascara?: string;
  moneda: CodigoMoneda;
  saldo: number;
  color: string; // token chart-N
  icono: string;
  esBolsillo?: boolean;
}

export const cuentas: Cuenta[] = [
  { id: "c1", nombre: "Popular Nómina", tipo: "bancaria", banco: "Banco Popular", mascara: "1234", moneda: "DOP", saldo: 25000, color: "chart-1", icono: "Landmark" },
  { id: "c2", nombre: "Ahorros", tipo: "bancaria", banco: "Banreservas", mascara: "5678", moneda: "DOP", saldo: 45500, color: "chart-2", icono: "PiggyBank" },
  { id: "c3", nombre: "Efectivo", tipo: "efectivo", moneda: "DOP", saldo: 3200, color: "chart-3", icono: "Banknote" },
  { id: "c4", nombre: "Wise", tipo: "billetera_digital", banco: "Wise", moneda: "USD", saldo: 340, color: "chart-6", icono: "Smartphone" },
  { id: "c5", nombre: "Fondo de emergencia", tipo: "bolsillo_virtual", banco: "Banreservas", moneda: "DOP", saldo: 75000, color: "chart-5", icono: "Shield", esBolsillo: true },
];

// ── Tarjetas de crédito ──────────────────────────────────────────────────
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

export const tarjetas: Tarjeta[] = [
  { id: "t1", emisor: "Banco Popular", red: "visa", alias: "Visa Clásica Popular", limite: 50000, saldo: 32000, moneda: "DOP", diaCorte: 15, diaPago: 5, diasHastaCorte: 3, color: "chart-1" },
  { id: "t2", emisor: "BHD", red: "mastercard", alias: "Mastercard Oro", limite: 80000, saldo: 48000, moneda: "DOP", diaCorte: 28, diaPago: 18, diasHastaCorte: 16, color: "chart-3" },
];

// ── Transacciones ────────────────────────────────────────────────────────
export type MetodoPago = "debito" | "credito" | "efectivo" | "transferencia" | "digital";

export interface Movimiento {
  id: string;
  tipo: TipoMovimiento;
  fecha: string; // ISO con hora
  descripcion: string;
  categoria?: string;
  subcategoria?: string;
  categoriaIcono?: string;
  categoriaColor?: string; // token chart-N (tile del prototipo)
  monto: string; // NUMERIC como string -- nunca number (regla del proyecto)
  moneda: CodigoMoneda;
  cuenta: string;
  cuentaTipo?: string; // tipo_cuenta real (efectivo|bancaria|...), no inferir por nombre
  cuentaMascara?: string;  // últimos 4 dígitos de la cuenta
  cuentaDestino?: string;
  notas?: string;
  esHormiga?: boolean;
  esExtraordinario?: boolean;
  conciliado?: boolean;
  // Campos nuevos para fila expandible
  metodoPago?: MetodoPago;
  recurrente?: boolean;
  centroCosto?: string;
  proyecto?: string;
  etiqueta?: string;   // tag único (Semanal, Fijo, Ocasional, Ocio…)
  adjunto?: string;    // nombre de archivo adjunto
}

export const movimientos: Movimiento[] = [
  {
    id: "m1", tipo: "gasto", fecha: "2026-07-12T08:45:00",
    descripcion: "Supermercado Nacional",
    categoria: "Alimentación", subcategoria: "Supermercado",
    categoriaIcono: "ShoppingCart", categoriaColor: "chart-2",
    monto: "850.00", moneda: "DOP",
    cuenta: "Visa Clásica Popular", cuentaMascara: "4242",
    notas: "Compra semanal de despensa",
    conciliado: true, metodoPago: "credito", recurrente: true,
    centroCosto: "Hogar", proyecto: "Casa",
    etiqueta: "Semanal", adjunto: "Factura.pdf",
  },
  {
    id: "m2", tipo: "ingreso", fecha: "2026-07-12T08:00:00",
    descripcion: "Salario",
    categoria: "Ingresos", subcategoria: "Salario quincenal",
    categoriaIcono: "Wallet", categoriaColor: "chart-1",
    monto: "2800.00", moneda: "DOP",
    cuenta: "Cuenta Nómina", cuentaMascara: "1234",
    conciliado: true, metodoPago: "transferencia", recurrente: true,
    etiqueta: "Fijo",
  },
  {
    id: "m3", tipo: "gasto", fecha: "2026-07-12T07:30:00",
    descripcion: "Uber",
    categoria: "Transporte", subcategoria: "Movilidad",
    categoriaIcono: "Car", categoriaColor: "chart-3",
    monto: "320.00", moneda: "DOP",
    cuenta: "Visa Clásica", cuentaMascara: "4242",
    esHormiga: true, metodoPago: "credito",
    etiqueta: "Movilidad",
  },
  {
    id: "m4", tipo: "gasto", fecha: "2026-07-11T20:15:00",
    descripcion: "Restaurante La Terraza",
    categoria: "Estilo de vida", subcategoria: "Comida",
    categoriaIcono: "UtensilsCrossed", categoriaColor: "chart-7",
    monto: "1250.00", moneda: "DOP",
    cuenta: "Visa Clásica", cuentaMascara: "4242",
    metodoPago: "credito", etiqueta: "Ocasional",
  },
  {
    id: "m5", tipo: "transferencia_interna", fecha: "2026-07-11T17:40:00",
    descripcion: "Transferencia a Ahorros",
    categoria: "Transferencia", subcategoria: "Interna",
    categoriaIcono: "ArrowRightLeft", categoriaColor: "chart-5",
    monto: "2000.00", moneda: "DOP",
    cuenta: "Cuenta Nómina", cuentaMascara: "1234",
    cuentaDestino: "Ahorros",
    conciliado: true, metodoPago: "transferencia",
  },
  {
    id: "m6", tipo: "gasto", fecha: "2026-07-11T18:20:00",
    descripcion: "Cine",
    categoria: "Entretenimiento", subcategoria: "Películas",
    categoriaIcono: "Clapperboard", categoriaColor: "chart-4",
    monto: "450.00", moneda: "DOP",
    cuenta: "Efectivo",
    esHormiga: true, metodoPago: "efectivo", etiqueta: "Ocio",
  },
  {
    id: "m7", tipo: "gasto", fecha: "2026-07-10T19:50:00",
    descripcion: "Pago de alquiler",
    categoria: "Vivienda", subcategoria: "Alquiler",
    categoriaIcono: "Home", categoriaColor: "chart-1",
    monto: "12000.00", moneda: "DOP",
    cuenta: "Transferencia", cuentaMascara: "1234",
    conciliado: true, metodoPago: "transferencia",
    recurrente: true, centroCosto: "Hogar", etiqueta: "Fijo",
  },
  {
    id: "m8", tipo: "gasto", fecha: "2026-07-10T12:30:00",
    descripcion: "Electricidad",
    categoria: "Servicios", subcategoria: "EDESUR",
    categoriaIcono: "Zap", categoriaColor: "chart-6",
    monto: "1650.00", moneda: "DOP",
    cuenta: "Popular Nómina", cuentaMascara: "1234",
    conciliado: true, metodoPago: "debito",
    recurrente: true, centroCosto: "Hogar", etiqueta: "Fijo",
  },
  {
    id: "m9", tipo: "ingreso", fecha: "2026-07-10T09:00:00",
    descripcion: "Proyecto freelance",
    categoria: "Ingresos", subcategoria: "Trabajo independiente",
    categoriaIcono: "TrendingUp", categoriaColor: "chart-2",
    monto: "5000.00", moneda: "DOP",
    cuenta: "Wise",
    metodoPago: "digital", proyecto: "Diseño web",
  },
  {
    id: "m10", tipo: "gasto", fecha: "2026-07-09T13:15:00",
    descripcion: "Compra en Amazon",
    categoria: "Compras", subcategoria: "Electrónicos",
    categoriaIcono: "Gift", categoriaColor: "chart-4",
    monto: "1980.00", moneda: "DOP",
    cuenta: "Mastercard Oro",
    esExtraordinario: true, metodoPago: "credito",
    notas: "Audífonos de regalo",
  },
  {
    id: "m11", tipo: "gasto", fecha: "2026-07-09T09:10:00",
    descripcion: "Café Santo Domingo",
    categoria: "Alimentación", subcategoria: "Cafetería",
    categoriaIcono: "Coffee", categoriaColor: "chart-2",
    monto: "120.00", moneda: "DOP",
    cuenta: "Efectivo",
    esHormiga: true, metodoPago: "efectivo",
  },
  {
    id: "m12", tipo: "pago_deuda", fecha: "2026-07-08T10:15:00",
    descripcion: "Pago préstamo vehículo",
    categoria: "Deudas", subcategoria: "Préstamo vehicular",
    categoriaIcono: "Car", categoriaColor: "chart-8",
    monto: "6500.00", moneda: "DOP",
    cuenta: "Popular Nómina", cuentaMascara: "1234",
    notas: "Cuota 28 de 60 · interés RD$ 2,120 · capital RD$ 4,380",
    conciliado: true, metodoPago: "debito", recurrente: true, etiqueta: "Fijo",
  },
  {
    id: "m13", tipo: "gasto", fecha: "2026-07-07T16:40:00",
    descripcion: "Farmacia Carol",
    categoria: "Salud", subcategoria: "Farmacia",
    categoriaIcono: "HeartPulse", categoriaColor: "chart-7",
    monto: "940.00", moneda: "DOP",
    cuenta: "Efectivo",
    metodoPago: "efectivo",
  },
  {
    id: "m14", tipo: "gasto", fecha: "2026-07-06T21:00:00",
    descripcion: "Netflix",
    categoria: "Entretenimiento", subcategoria: "Suscripciones",
    categoriaIcono: "Clapperboard", categoriaColor: "chart-4",
    monto: "649.00", moneda: "DOP",
    cuenta: "Visa Clásica Popular", cuentaMascara: "4242",
    esHormiga: true, conciliado: true, metodoPago: "credito",
    recurrente: true, etiqueta: "Fijo",
  },
  {
    id: "m15", tipo: "gasto", fecha: "2026-07-05T11:00:00",
    descripcion: "Colegio",
    categoria: "Educación", subcategoria: "Mensualidad",
    categoriaIcono: "GraduationCap", categoriaColor: "chart-6",
    monto: "8000.00", moneda: "DOP",
    cuenta: "Popular Nómina", cuentaMascara: "1234",
    conciliado: true, metodoPago: "debito",
    recurrente: true, etiqueta: "Fijo",
  },
];

export const totalesMes = {
  periodo: "Junio 2026",
  ingresos: 55000,
  gastos: 34670,
  ahorro: 20330,
  variacionIngresos: 8,
  variacionGastos: 5,
  variacionAhorro: 20,
};

// ── Distribución de gastos (mes actual) ──────────────────────────────────
export const gastoPorCategoria = [
  { categoria: "Vivienda", monto: 12134, color: "chart-1" },
  { categoria: "Alimentación", monto: 6934, color: "chart-2" },
  { categoria: "Transporte", monto: 5201, color: "chart-3" },
  { categoria: "Estilo de vida", monto: 3467, color: "chart-4" },
  { categoria: "Salud", monto: 2167, color: "chart-7" },
  { categoria: "Otros", monto: 4767, color: "chart-8" },
];

// ── Presupuesto del mes ──────────────────────────────────────────────────
export interface LineaPresupuesto {
  id: string;
  categoria: string;
  icono: string;
  color: string;
  presupuestado: number;
  gastado: number;
  macro: "necesidad" | "deseo" | "ahorro_deuda";
}

export const presupuesto = {
  periodo: "Junio 2026",
  total: 55000,
  gastado: 34670,
  lineas: [
    { id: "p1", categoria: "Vivienda", icono: "Home", color: "chart-1", presupuestado: 15000, gastado: 12000, macro: "necesidad" },
    { id: "p2", categoria: "Alimentación", icono: "UtensilsCrossed", color: "chart-2", presupuestado: 8000, gastado: 6934, macro: "necesidad" },
    { id: "p3", categoria: "Transporte", icono: "Car", color: "chart-3", presupuestado: 6000, gastado: 5201, macro: "necesidad" },
    { id: "p4", categoria: "Estilo de vida", icono: "Sparkles", color: "chart-4", presupuestado: 5000, gastado: 3467, macro: "deseo" },
    { id: "p5", categoria: "Salud", icono: "HeartPulse", color: "chart-7", presupuestado: 3000, gastado: 2167, macro: "necesidad" },
    { id: "p6", categoria: "Educación", icono: "GraduationCap", color: "chart-6", presupuestado: 9000, gastado: 8000, macro: "necesidad" },
    { id: "p7", categoria: "Otros", icono: "LayoutGrid", color: "chart-8", presupuestado: 9000, gastado: 6934, macro: "deseo" },
  ] as LineaPresupuesto[],
};

export const disponibleGastar = { monto: 8450, de: 15000, pctPresupuesto: 56 };
export const ahorroDelMes = { monto: 12300, pctMeta: 68, faltan: 5700 };

// ── Metas ────────────────────────────────────────────────────────────────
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
export type CategoriaMeta = "vivienda" | "viaje" | "educacion" | "tecnologia" | "vehiculo" | "emergencia" | "salud" | "entretenimiento" | "ahorro" | "negocio" | "otro";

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
  /** Índice de la imagen en la galería base, o data URL si es custom */
  imagen?: string;
  categoria?: CategoriaMeta;
  prioridad?: PrioridadMeta;
  aportesMensuales?: number;
  incluirPatrimonio?: boolean;
  recordatorios?: boolean;
  aportes?: Aporte[];
  serieProgreso?: { mes: string; monto: number }[];
}

/** Catálogo de categorías de metas con ícono y color */
export const categoriasMeta: { valor: CategoriaMeta; etiqueta: string; icono: string; color: string }[] = [
  { valor: "vivienda", etiqueta: "Vivienda", icono: "Home", color: "chart-1" },
  { valor: "viaje", etiqueta: "Viaje", icono: "Plane", color: "chart-6" },
  { valor: "educacion", etiqueta: "Educación", icono: "GraduationCap", color: "chart-4" },
  { valor: "tecnologia", etiqueta: "Tecnología", icono: "Laptop", color: "chart-3" },
  { valor: "vehiculo", etiqueta: "Vehículo", icono: "Car", color: "chart-7" },
  { valor: "emergencia", etiqueta: "Emergencia", icono: "Shield", color: "chart-5" },
  { valor: "salud", etiqueta: "Salud", icono: "HeartPulse", color: "chart-7" },
  { valor: "entretenimiento", etiqueta: "Entretenimiento", icono: "Sparkles", color: "chart-4" },
  { valor: "ahorro", etiqueta: "Ahorro general", icono: "PiggyBank", color: "chart-2" },
  { valor: "negocio", etiqueta: "Negocio", icono: "Building2", color: "chart-8" },
  { valor: "otro", etiqueta: "Otro", icono: "Target", color: "chart-8" },
];

/**
 * Galería de imágenes base para metas.
 * Incluye URLs de imágenes de alta calidad para usar como portada de las metas.
 */
export const galeriaImagenesBase: { id: string; etiqueta: string; url: string; icono?: string; color1?: string; color2?: string }[] = [
  { id: "img-casa", etiqueta: "Casa", url: "https://images.unsplash.com/photo-1518780664697-55e3ad937233?auto=format&fit=crop&w=400&q=80", icono: "Home", color1: "#3b82f6", color2: "#1e40af" },
  { id: "img-viaje", etiqueta: "Viaje", url: "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=400&q=80", icono: "Plane", color1: "#06b6d4", color2: "#0284c7" },
  { id: "img-educacion", etiqueta: "Educación", url: "https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=400&q=80", icono: "GraduationCap", color1: "#8b5cf6", color2: "#6d28d9" },
  { id: "img-tech", etiqueta: "Tecnología", url: "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=400&q=80", icono: "Laptop", color1: "#64748b", color2: "#334155" },
  { id: "img-auto", etiqueta: "Vehículo", url: "https://images.unsplash.com/photo-1494976388531-d1058494cdd8?auto=format&fit=crop&w=400&q=80", icono: "Car", color1: "#f97316", color2: "#c2410c" },
  { id: "img-escudo", etiqueta: "Emergencia", url: "https://images.unsplash.com/photo-1533086723868-6060511e4168?auto=format&fit=crop&w=400&q=80", icono: "Shield", color1: "#10b981", color2: "#047857" },
  { id: "img-vacaciones", etiqueta: "Vacaciones", url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=400&q=80", icono: "Sparkles", color1: "#f59e0b", color2: "#d97706" },
  { id: "img-salud", etiqueta: "Salud", url: "https://images.unsplash.com/photo-1505751172876-fa1923c5c528?auto=format&fit=crop&w=400&q=80", icono: "HeartPulse", color1: "#ec4899", color2: "#be185d" },
  { id: "img-ahorro", etiqueta: "Ahorro", url: "https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?auto=format&fit=crop&w=400&q=80", icono: "PiggyBank", color1: "#22c55e", color2: "#15803d" },
  { id: "img-regalo", etiqueta: "Regalos", url: "https://images.unsplash.com/photo-1512909006721-3d6018887383?auto=format&fit=crop&w=400&q=80", icono: "Gift", color1: "#e11d48", color2: "#9f1239" },
  { id: "img-negocio", etiqueta: "Negocio", url: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=400&q=80", icono: "Building2", color1: "#475569", color2: "#1e293b" },
  { id: "img-trofeo", etiqueta: "Logro", url: "https://images.unsplash.com/photo-1578269174936-2709b6aeb913?auto=format&fit=crop&w=400&q=80", icono: "Trophy", color1: "#eab308", color2: "#a16207" },
];

export const objetivos: Objetivo[] = [
  {
    id: "o1", nombre: "Viaje a Europa", tipo: "meta_compra",
    paraQue: "Vacaciones familiares", descripcion: "Viaje soñado por Italia, Francia y España con la familia",
    objetivo: 80000, acumulado: 45000, fechaObjetivo: "2026-12-15", moneda: "DOP",
    color: "chart-1", icono: "Plane", imagen: "img-viaje",
    categoria: "viaje", prioridad: "alta", aportesMensuales: 5000,
    incluirPatrimonio: false, recordatorios: true,
    aportes: [
      { id: "a1", fecha: "2026-07-10", monto: 5000, tipo: "mensual", cuenta: "Cuenta Ahorro ****1234", metodoPago: "Transferencia" },
      { id: "a2", fecha: "2026-06-10", monto: 5000, tipo: "mensual", cuenta: "Cuenta Ahorro ****1234", metodoPago: "Transferencia" },
      { id: "a3", fecha: "2026-05-15", monto: 3000, tipo: "adicional", nota: "Bono de trabajo", cuenta: "Cuenta Ahorro ****1234", metodoPago: "Depósito" },
      { id: "a4", fecha: "2026-05-10", monto: 5000, tipo: "mensual", cuenta: "Cuenta Ahorro ****1234", metodoPago: "Transferencia" },
      { id: "a5", fecha: "2026-04-10", monto: 5000, tipo: "mensual", cuenta: "Cuenta Ahorro ****1234", metodoPago: "Transferencia" },
      { id: "a6", fecha: "2026-03-10", monto: 5000, tipo: "mensual", cuenta: "Cuenta Ahorro ****1234", metodoPago: "Transferencia" },
    ],
    serieProgreso: [
      { mes: "Ene", monto: 15000 }, { mes: "Feb", monto: 20000 },
      { mes: "Mar", monto: 25000 }, { mes: "Abr", monto: 30000 },
      { mes: "May", monto: 38000 }, { mes: "Jun", monto: 43000 },
      { mes: "Jul", monto: 45000 },
    ],
  },
  {
    id: "o2", nombre: "Fondo de emergencia", tipo: "fondo_emergencia",
    paraQue: "6 meses de gastos esenciales", descripcion: "Colchón financiero para imprevistos",
    objetivo: 120000, acumulado: 75000, moneda: "DOP",
    color: "chart-5", icono: "Shield", imagen: "img-escudo",
    categoria: "emergencia", prioridad: "alta", aportesMensuales: 8000,
    incluirPatrimonio: true, recordatorios: true,
    aportes: [
      { id: "a7", fecha: "2026-07-05", monto: 8000, tipo: "mensual", cuenta: "Cuenta Nómina ****4589", metodoPago: "Débito automático" },
      { id: "a7-ret", fecha: "2026-06-20", monto: -15000, tipo: "retiro", nota: "Reparación del aire acondicionado", cuenta: "Cuenta Nómina ****4589", metodoPago: "Transferencia" },
      { id: "a8", fecha: "2026-06-05", monto: 8000, tipo: "mensual", cuenta: "Cuenta Nómina ****4589", metodoPago: "Débito automático" },
      { id: "a9", fecha: "2026-05-05", monto: 8000, tipo: "mensual", cuenta: "Cuenta Nómina ****4589", metodoPago: "Débito automático" },
      { id: "a10", fecha: "2026-04-05", monto: 8000, tipo: "mensual", cuenta: "Cuenta Nómina ****4589", metodoPago: "Débito automático" },
    ],
    serieProgreso: [
      { mes: "Ene", monto: 35000 }, { mes: "Feb", monto: 43000 },
      { mes: "Mar", monto: 51000 }, { mes: "Abr", monto: 59000 },
      { mes: "May", monto: 67000 }, { mes: "Jun", monto: 75000 },
      { mes: "Jul", monto: 75000 },
    ],
  },
  {
    id: "o3", nombre: "Laptop nueva", tipo: "meta_compra",
    paraQue: "Equipo de trabajo", descripcion: "MacBook Pro para desarrollo y diseño",
    objetivo: 50000, acumulado: 25000, fechaObjetivo: "2026-10-01", moneda: "DOP",
    color: "chart-4", icono: "Laptop", imagen: "img-tech",
    categoria: "tecnologia", prioridad: "media", aportesMensuales: 5000,
    incluirPatrimonio: false, recordatorios: false,
    aportes: [
      { id: "a11", fecha: "2026-07-01", monto: 5000, tipo: "mensual", cuenta: "Cuenta Ahorro ****1234", metodoPago: "Transferencia" },
      { id: "a12", fecha: "2026-06-01", monto: 5000, tipo: "mensual", cuenta: "Cuenta Ahorro ****1234", metodoPago: "Transferencia" },
      { id: "a13", fecha: "2026-05-01", monto: 5000, tipo: "mensual", cuenta: "Cuenta Ahorro ****1234", metodoPago: "Transferencia" },
    ],
    serieProgreso: [
      { mes: "Ene", monto: 5000 }, { mes: "Feb", monto: 8000 },
      { mes: "Mar", monto: 12000 }, { mes: "Abr", monto: 15000 },
      { mes: "May", monto: 20000 }, { mes: "Jun", monto: 25000 },
      { mes: "Jul", monto: 25000 },
    ],
  },
  {
    id: "o4", nombre: "Casa propia", tipo: "meta_compra",
    paraQue: "Inicial del apartamento", descripcion: "Ahorro para el inicial de un apartamento en Santo Domingo",
    objetivo: 1500000, acumulado: 150000, fechaObjetivo: "2028-06-30", moneda: "DOP",
    color: "chart-2", icono: "Home", imagen: "img-casa",
    categoria: "vivienda", prioridad: "alta", aportesMensuales: 30000,
    incluirPatrimonio: true, recordatorios: true,
    aportes: [
      { id: "a14", fecha: "2026-07-01", monto: 30000, tipo: "mensual" },
      { id: "a15", fecha: "2026-06-01", monto: 30000, tipo: "mensual" },
      { id: "a16", fecha: "2026-05-01", monto: 30000, tipo: "mensual" },
      { id: "a17", fecha: "2026-04-15", monto: 10000, tipo: "adicional", nota: "Ahorro extra" },
    ],
    serieProgreso: [
      { mes: "Ene", monto: 20000 }, { mes: "Feb", monto: 40000 },
      { mes: "Mar", monto: 60000 }, { mes: "Abr", monto: 100000 },
      { mes: "May", monto: 120000 }, { mes: "Jun", monto: 150000 },
      { mes: "Jul", monto: 150000 },
    ],
  },
  {
    id: "o5", nombre: "Educación", tipo: "sinking_fund",
    paraQue: "Maestría en finanzas", descripcion: "Ahorro para programa de maestría en 2027",
    objetivo: 40000, acumulado: 25000, fechaObjetivo: "2027-05-30", moneda: "DOP",
    color: "chart-6", icono: "GraduationCap", imagen: "img-educacion",
    categoria: "educacion", prioridad: "media", aportesMensuales: 3000,
    incluirPatrimonio: false, recordatorios: true,
    aportes: [
      { id: "a18", fecha: "2026-07-01", monto: 3000, tipo: "mensual" },
      { id: "a19", fecha: "2026-06-01", monto: 3000, tipo: "mensual" },
    ],
    serieProgreso: [
      { mes: "Ene", monto: 10000 }, { mes: "Feb", monto: 13000 },
      { mes: "Mar", monto: 16000 }, { mes: "Abr", monto: 19000 },
      { mes: "May", monto: 22000 }, { mes: "Jun", monto: 25000 },
      { mes: "Jul", monto: 25000 },
    ],
  },
  {
    id: "o6", nombre: "Reto 52 semanas", tipo: "reto_ahorro",
    paraQue: "Regalos de diciembre", descripcion: "Reto de ahorro progresivo semanal completado",
    objetivo: 68900, acumulado: 68900, fechaObjetivo: "2025-12-31", moneda: "DOP",
    color: "chart-3", icono: "Trophy", imagen: "img-trofeo",
    categoria: "ahorro", completada: true,
    aportes: [],
    serieProgreso: [],
  },
];

export const resumenMetas = {
  activas: 5,
  ahorradoTotal: 123456789,
  progresoPromedio: 68,
};

// ── Deudas ───────────────────────────────────────────────────────────────
export interface Deuda {
  id: string;
  nombre: string;
  tipo: "tarjeta_credito" | "prestamo_personal" | "prestamo_vehicular" | "hipoteca" | "prestamo_informal";
  acreedor: string;
  saldo: number;
  original: number;
  tasaAnual: number;
  cuota?: number;
  cuotasRestantes?: number;
  moneda: CodigoMoneda;
}

export const deudas: Deuda[] = [
  { id: "d1", nombre: "Préstamo Personal", tipo: "prestamo_personal", acreedor: "Banreservas", saldo: 135000, original: 200000, tasaAnual: 18.5, cuota: 6500, cuotasRestantes: 24, moneda: "DOP" },
  { id: "d2", nombre: "Préstamo vehículo", tipo: "prestamo_vehicular", acreedor: "Banco Popular", saldo: 130000, original: 420000, tasaAnual: 16.5, cuota: 9800, cuotasRestantes: 15, moneda: "DOP" },
];

export const resumenDeudas = {
  total: 265000,
  utilizacionCredito: 62,
};

// ── Patrimonio ───────────────────────────────────────────────────────────
export const patrimonio = {
  neto: 680500,
  activos: 1245500,
  pasivos: 565000,
  deltaVsMesAnterior: 15200,
  detalle: [
    { nombre: "Cuentas", monto: 73700, icono: "Landmark", color: "chart-1" },
    { nombre: "Inversiones", monto: 420000, icono: "TrendingUp", color: "chart-2" },
    { nombre: "Bienes", monto: 751800, icono: "Home", color: "chart-3" },
  ],
};

export const patrimonioSerie = [
  { mes: "Ene", neto: 601000 },
  { mes: "Feb", neto: 618000 },
  { mes: "Mar", neto: 632000 },
  { mes: "Abr", neto: 645000 },
  { mes: "May", neto: 665300 },
  { mes: "Jun", neto: 680500 },
];

// ── Flujo de caja ────────────────────────────────────────────────────────
export const flujoMensual = [
  { mes: "Ene", ingresos: 48000, gastos: 36000, ahorro: 12000 },
  { mes: "Feb", ingresos: 50000, gastos: 33500, ahorro: 16500 },
  { mes: "Mar", ingresos: 47000, gastos: 35200, ahorro: 11800 },
  { mes: "Abr", ingresos: 52000, gastos: 34100, ahorro: 17900 },
  { mes: "May", ingresos: 51000, gastos: 33000, ahorro: 18000 },
  { mes: "Jun", ingresos: 55000, gastos: 34670, ahorro: 20330 },
];

// ── Inversiones ──────────────────────────────────────────────────────────
export const inversiones = {
  total: 420000,
  delta: 18500,
  deltaPct: 4.6,
  serie: [
    { mes: "Ene", valor: 355000 },
    { mes: "Feb", valor: 368000 },
    { mes: "Mar", valor: 362000 },
    { mes: "Abr", valor: 385000 },
    { mes: "May", valor: 401500 },
    { mes: "Jun", valor: 420000 },
  ],
  portafolio: [
    { nombre: "Fondos de inversión", monto: 220000, pct: 52.4, color: "chart-1", icono: "Landmark" },
    { nombre: "Acciones", monto: 120000, pct: 28.6, color: "chart-6", icono: "TrendingUp" },
    { nombre: "Bonos", monto: 60000, pct: 14.3, color: "chart-3", icono: "Receipt" },
    { nombre: "Otros", monto: 20000, pct: 4.7, color: "chart-4", icono: "LayoutGrid" },
  ],
};

// ── Gasto hormiga ────────────────────────────────────────────────────────
export const gastoHormiga = { mes: 3980, topCategorias: ["Café", "Delivery", "Apps"] };
