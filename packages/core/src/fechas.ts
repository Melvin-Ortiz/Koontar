/**
 * Fechas contables: siempre "YYYY-MM-DD" (sin hora) en la zona del espacio.
 * Nunca `new Date("2027-01-15")`, que se interpreta en UTC y en RD (UTC−4) corre el día.
 */

export type Fecha = string; // YYYY-MM-DD

const MESES_CORTOS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];
const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export function partes(f: Fecha): { anio: number; mes: number; dia: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f);
  if (!m) throw new Error(`Fecha inválida: "${f}"`);
  return { anio: Number(m[1]), mes: Number(m[2]), dia: Number(m[3]) };
}

export function crear(anio: number, mes: number, dia: number): Fecha {
  return `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

/** Días del mes (mes 1-12). */
export function diasDelMes(anio: number, mes: number): number {
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate();
}

function aUtc(f: Fecha): number {
  const { anio, mes, dia } = partes(f);
  return Date.UTC(anio, mes - 1, dia);
}

function deUtc(ms: number): Fecha {
  const d = new Date(ms);
  return crear(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** La fecha de hoy en una zona horaria. */
export function hoyEn(zona: string, ahora: Date = new Date()): Fecha {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: zona,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ahora);
}

export function sumarDias(f: Fecha, n: number): Fecha {
  return deUtc(aUtc(f) + n * 86_400_000);
}

export function diasEntre(desde: Fecha, hasta: Fecha): number {
  return Math.round((aUtc(hasta) - aUtc(desde)) / 86_400_000);
}

/** Suma meses recortando al último día (31 ene + 1 mes = 28 feb), como Postgres. */
export function sumarMeses(f: Fecha, n: number): Fecha {
  const { anio, mes, dia } = partes(f);
  const total = anio * 12 + (mes - 1) + n;
  const a = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return crear(a, m, Math.min(dia, diasDelMes(a, m)));
}

export function inicioDeMes(f: Fecha): Fecha {
  const { anio, mes } = partes(f);
  return crear(anio, mes, 1);
}

export function finDeMes(f: Fecha): Fecha {
  const { anio, mes } = partes(f);
  return crear(anio, mes, diasDelMes(anio, mes));
}

/** Día de un mes recortado al último día disponible (día 31 en abril → 30). */
export function diaDelMes(mesDe: Fecha, dia: number): Fecha {
  const { anio, mes } = partes(mesDe);
  return crear(anio, mes, Math.min(dia, diasDelMes(anio, mes)));
}

export type Frecuencia = 'semanal' | 'quincenal' | 'mensual' | 'anual';

/**
 * Igual que public.sumar_periodo en SQL (las dos tienen las mismas pruebas): quincenal
 * alterna entre el 15 y el último día del mes (o el 30).
 */
export function sumarPeriodo(f: Fecha, frecuencia: Frecuencia, n = 1): Fecha {
  if (n <= 0) return f;
  switch (frecuencia) {
    case 'semanal':
      return sumarDias(f, 7 * n);
    case 'mensual':
      return sumarMeses(f, n);
    case 'anual':
      return sumarMeses(f, 12 * n);
    case 'quincenal': {
      let d = f;
      for (let i = 0; i < n; i++) {
        const { anio, mes, dia } = partes(d);
        const tope = Math.min(30, diasDelMes(anio, mes));
        if (dia < 15) d = crear(anio, mes, 15);
        else if (dia < tope) d = crear(anio, mes, tope);
        else d = diaDelMes(sumarMeses(crear(anio, mes, 1), 1), 15);
      }
      return d;
    }
  }
}

/**
 * La quincena que toca en esa fecha o la siguiente: el 15 o el último día del mes (o el 30).
 * Un pago quincenal que empieza el 28 cae el 30, no dos días después de la primera ronda.
 */
export function alinearQuincena(f: Fecha): Fecha {
  return sumarPeriodo(sumarDias(f, -1), 'quincenal', 1);
}

/** "12 ene", o "12 ene 2027" si no es el año de `hoy`. */
export function corta(f: Fecha, hoy?: Fecha): string {
  const { anio, mes, dia } = partes(f);
  const base = `${dia} ${MESES_CORTOS[mes - 1]}`;
  if (hoy && partes(hoy).anio === anio) return base;
  return hoy ? `${base} ${anio}` : base;
}

/** "Hoy", "Ayer", "Mañana" o "12 ene". */
export function relativa(f: Fecha, hoy: Fecha): string {
  const d = diasEntre(hoy, f);
  if (d === 0) return 'Hoy';
  if (d === -1) return 'Ayer';
  if (d === 1) return 'Mañana';
  return corta(f, hoy);
}

/** "lunes 12 de enero". */
export function larga(f: Fecha): string {
  const { mes, dia } = partes(f);
  const dow = new Date(aUtc(f)).getUTCDay();
  return `${DIAS[dow]} ${dia} de ${MESES[mes - 1]}`;
}

/** "enero 2027". */
export function nombreMes(f: Fecha): string {
  const { anio, mes } = partes(f);
  return `${MESES[mes - 1]} ${anio}`;
}

export function nombreMesCorto(f: Fecha): string {
  return MESES_CORTOS[partes(f).mes - 1] ?? '';
}

/** "en 3 días", "mañana", "hoy", "hace 2 días". */
export function plazo(f: Fecha, hoy: Fecha): string {
  const d = diasEntre(hoy, f);
  if (d === 0) return 'hoy';
  if (d === 1) return 'mañana';
  if (d === -1) return 'ayer';
  if (d > 1) return `en ${d} días`;
  return `hace ${-d} días`;
}

export function esFecha(texto: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const { anio, mes, dia } = partes(texto);
  return mes >= 1 && mes <= 12 && dia >= 1 && dia <= diasDelMes(anio, mes);
}
