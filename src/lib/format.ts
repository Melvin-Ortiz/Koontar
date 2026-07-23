/**
 * Formato de presentación de dinero, fechas y porcentajes.
 *
 * IMPORTANTE (regla del proyecto): este módulo es SOLO para MOSTRAR. Ningún
 * cálculo financiero pasa por aquí — la aritmética de dinero se hace con
 * Dinero.js sobre valores NUMERIC (Fase 5). Aquí recibimos un valor ya
 * calculado y lo formateamos con Intl para la interfaz.
 */

export type CodigoMoneda = "DOP" | "USD" | "EUR" | (string & {});

const SIMBOLOS: Record<string, string> = {
  DOP: "RD$",
  USD: "US$",
  EUR: "€",
};

const LOCALE = "es-DO";

/** Símbolo de la moneda (fallback: el propio código). */
export function simboloMoneda(codigo: CodigoMoneda): string {
  return SIMBOLOS[codigo] ?? codigo;
}

interface OpcionesMoneda {
  /** Mostrar decimales. Por defecto sí; en tarjetas grandes a veces conviene ocultarlos. */
  decimales?: boolean;
  /** Mostrar el signo + en positivos (para flujos/balances). */
  signoExplicito?: boolean;
  /** Formato compacto para números grandes: 1.2M en vez de 1,234,567. */
  compacto?: boolean;
}

/**
 * Formatea un monto con el símbolo de su moneda.
 * Acepta number o string (el cliente Supabase devuelve NUMERIC como string).
 */
export function formatMoney(
  monto: number | string | null | undefined,
  codigo: CodigoMoneda = "DOP",
  opciones: OpcionesMoneda = {},
): string {
  const { decimales = true, signoExplicito = false, compacto = false } = opciones;
  const valor = typeof monto === "string" ? Number(monto) : (monto ?? 0);
  const seguro = Number.isFinite(valor) ? valor : 0;

  const nf = new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: decimales ? 2 : 0,
    maximumFractionDigits: decimales ? 2 : 0,
    notation: compacto ? "compact" : "standard",
    signDisplay: signoExplicito ? "exceptZero" : "auto",
  });

  const simbolo = simboloMoneda(codigo);
  const num = nf.format(seguro);

  // Estilo del prototipo: "RD$ 8,450" (espacio tras el símbolo); el signo va
  // antes del símbolo: -RD$ 1,200 / +RD$ 1,200
  if (num.startsWith("-")) return `-${simbolo} ${num.slice(1)}`;
  if (num.startsWith("+")) return `+${simbolo} ${num.slice(1)}`;
  return `${simbolo} ${num}`;
}

/** Solo la parte numérica, sin símbolo (para tablas donde el símbolo va en el encabezado). */
export function formatNumero(
  monto: number | string | null | undefined,
  decimales = true,
): string {
  const valor = typeof monto === "string" ? Number(monto) : (monto ?? 0);
  const seguro = Number.isFinite(valor) ? valor : 0;
  return new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: decimales ? 2 : 0,
    maximumFractionDigits: decimales ? 2 : 0,
  }).format(seguro);
}

/** Porcentaje ya calculado (recibe 42 para 42%, no 0.42). */
export function formatPorcentaje(
  valor: number | string | null | undefined,
  decimales = 0,
): string {
  const n = typeof valor === "string" ? Number(valor) : (valor ?? 0);
  const seguro = Number.isFinite(n) ? n : 0;
  return `${new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(seguro)}%`;
}

const MESES = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic",
];

/**
 * "YYYY-MM-DD" (columnas `date` de Postgres, sin hora) se interpreta como
 * medianoche UTC si se pasa directo a `new Date()`; en timezones negativos
 * (RD es UTC-4) eso corre la fecha un día hacia atrás. Aquí se parsea en
 * el día local para que fecha_objetivo/fecha de cuotas no se corran.
 */
function parseFechaLocal(fecha: Date | string): Date {
  if (typeof fecha !== "string") return fecha;
  const soloFecha = /^\d{4}-\d{2}-\d{2}$/.test(fecha);
  if (!soloFecha) return new Date(fecha);
  const [y, m, d] = fecha.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** "12 jul" o "12 jul 2026" según includeYear. */
export function formatFecha(fecha: Date | string, includeYear = false): string {
  const d = parseFechaLocal(fecha);
  if (Number.isNaN(d.getTime())) return "—";
  const base = `${d.getDate()} ${MESES[d.getMonth()]}`;
  return includeYear ? `${base} ${d.getFullYear()}` : base;
}

/** "hoy", "ayer", o la fecha corta. */
export function formatFechaRelativa(fecha: Date | string): string {
  const d = parseFechaLocal(fecha);
  if (Number.isNaN(d.getTime())) return "—";
  const hoy = new Date();
  const dSolo = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const hoySolo = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const diffDias = Math.round((hoySolo.getTime() - dSolo.getTime()) / 86_400_000);
  if (diffDias === 0) return "Hoy";
  if (diffDias === 1) return "Ayer";
  if (diffDias === -1) return "Mañana";
  return formatFecha(d);
}

const NOMBRE_MES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** "julio 2026" — encabezado de periodo. */
export function nombrePeriodo(fecha: Date | string): string {
  const d = parseFechaLocal(fecha);
  return `${NOMBRE_MES[d.getMonth()]} ${d.getFullYear()}`;
}

export { parseFechaLocal };
