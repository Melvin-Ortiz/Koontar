/**
 * Plan: metas, reparto del ingreso, SAN, regalía y sueldo neto.
 */
import { aCentavos, deCentavos, type TextoMonto } from './monto';
import { diasEntre, sumarPeriodo, type Fecha, type Frecuencia } from './fechas';

const c = (t: TextoMonto) => Number(aCentavos(t));
const t = (n: number) => deCentavos(BigInt(Math.round(n)));

// ------------------------------------------------------------------ metas

export type EstadoMeta = 'completada' | 'adelantada' | 'a_tiempo' | 'en_riesgo' | 'sin_fecha';

/**
 * Cuánto apartar por periodo para llegar a tiempo y si se va bien. "A tiempo" admite un
 * 10 % de holgura sobre la línea recta entre el inicio y la fecha objetivo.
 */
export function estadoMeta(args: {
  objetivo: TextoMonto;
  apartado: TextoMonto;
  creada: Fecha;
  fechaObjetivo: Fecha | null;
  hoy: Fecha;
  frecuencia?: Frecuencia;
}): {
  estado: EstadoMeta;
  falta: TextoMonto;
  aportePorPeriodo: TextoMonto | null;
  periodos: number | null;
} {
  const objetivo = c(args.objetivo);
  const apartado = c(args.apartado);
  const falta = Math.max(objetivo - apartado, 0);
  if (falta === 0)
    return { estado: 'completada', falta: t(0), aportePorPeriodo: null, periodos: 0 };
  if (!args.fechaObjetivo)
    return { estado: 'sin_fecha', falta: t(falta), aportePorPeriodo: null, periodos: null };
  const frec = args.frecuencia ?? 'mensual';
  let periodos = 0;
  let d = args.hoy;
  while (d < args.fechaObjetivo && periodos < 600) {
    periodos++;
    d = sumarPeriodo(args.hoy, frec, periodos);
  }
  periodos = Math.max(periodos, 1);
  const total = Math.max(diasEntre(args.creada, args.fechaObjetivo), 1);
  const transcurrido = Math.min(Math.max(diasEntre(args.creada, args.hoy), 0), total);
  const esperado = objetivo * (transcurrido / total);
  const estado: EstadoMeta =
    apartado >= esperado * 1.1 && transcurrido > 0
      ? 'adelantada'
      : apartado >= esperado * 0.9
        ? 'a_tiempo'
        : 'en_riesgo';
  return { estado, falta: t(falta), aportePorPeriodo: t(Math.ceil(falta / periodos)), periodos };
}

/** Fondo de emergencia sugerido: meses de gasto promedio (3 por defecto). */
export function fondoEmergenciaSugerido(gastoMensual: TextoMonto, meses = 3): TextoMonto {
  return t(c(gastoMensual) * meses);
}

// ------------------------------------------------------------------ reparto

export type Reparto = { fijos: number; flexibles: number; metas: number };

export const REPARTO_SUGERIDO: Reparto = { fijos: 50, flexibles: 30, metas: 20 };

/** Reparte un ingreso según porcentajes, sin perder centavos (el sobrante va a fijos). */
export function repartir(ingreso: TextoMonto, r: Reparto = REPARTO_SUGERIDO) {
  const total = c(ingreso);
  const suma = r.fijos + r.flexibles + r.metas;
  if (suma <= 0) throw new Error('Reparto vacío');
  const flexibles = Math.floor((total * r.flexibles) / suma);
  const metas = Math.floor((total * r.metas) / suma);
  const fijos = total - flexibles - metas;
  return { fijos: t(fijos), flexibles: t(flexibles), metas: t(metas) };
}

// ------------------------------------------------------------------ SAN

export type RondaSan = { ronda: number; fecha: Fecha; recibe: number };

/** La ronda que se queda quien organiza, si se queda una: todos pagan una cuota más. */
export type RondaExtra = 'primera' | 'ultima' | null;

/** Quien recibe la ronda del organizador: no es ningún turno. */
export const ORGANIZADOR = 0;

/**
 * Calendario de un SAN: una ronda por periodo y los turnos en orden. Con ronda del organizador
 * hay una más, al principio o al final, y `recibe` es `ORGANIZADOR`.
 */
export function calendarioSan(
  inicio: Fecha,
  frecuencia: Exclude<Frecuencia, 'anual'>,
  participantes: number,
  extra: RondaExtra = null,
): RondaSan[] {
  const turnos = Array.from({ length: participantes }, (_, i) => i + 1);
  if (extra === 'primera') turnos.unshift(ORGANIZADOR);
  if (extra === 'ultima') turnos.push(ORGANIZADOR);
  return turnos.map((recibe, i) => ({
    ronda: i + 1,
    fecha: sumarPeriodo(inicio, frecuencia, i),
    recibe,
  }));
}

/**
 * Rondas vencidas en las que un turno no ha pagado: "quién debe". `organizador` es el turno de quien
 * organiza, si tiene: su propia ronda no se la paga a sí mismo.
 */
export function quienDebe(
  rondas: RondaSan[],
  participantes: number,
  pagos: readonly { ronda: number; turno: number }[],
  hoy: Fecha,
  organizador: number | null = null,
): { turno: number; rondas: number[] }[] {
  const vencidas = rondas.filter((r) => r.fecha <= hoy);
  const res: { turno: number; rondas: number[] }[] = [];
  for (let turno = 1; turno <= participantes; turno++) {
    const debe = vencidas
      .filter((r) => !(r.recibe === ORGANIZADOR && turno === organizador))
      .map((r) => r.ronda)
      .filter((ronda) => !pagos.some((p) => p.ronda === ronda && p.turno === turno));
    if (debe.length > 0) res.push({ turno, rondas: debe });
  }
  return res;
}

// ------------------------------------------------------------------ RD: regalía y sueldo neto

/**
 * Regalía pascual (Código de Trabajo, art. 219): la doceava parte de lo ganado en el año;
 * con un sueldo fijo, el sueldo mensual por los meses trabajados entre 12.
 * Tope legal: cinco salarios mínimos (no se aplica aquí: el salario mínimo cambia por sector).
 */
export function regalia(sueldoMensual: TextoMonto, mesesTrabajados = 12): TextoMonto {
  const m = Math.min(Math.max(mesesTrabajados, 0), 12);
  return t((c(sueldoMensual) * m) / 12);
}

/** De cada parámetro, el del año más nuevo; `anio` es el de la escala del ISR. */
export function parametrosDelAnio<F extends { anio: number; clave: string }>(filas: readonly F[]) {
  const por = new Map<string, F>();
  for (const f of filas) {
    if ((por.get(f.clave)?.anio ?? -1) < f.anio) por.set(f.clave, f);
  }
  return { anio: por.get('isr_escala')?.anio ?? null, filas: [...por.values()] };
}

export type TramoIsr = { desde: string; hasta: string | null; fijo: string; tasa: string };

/** Sueldo hasta donde se cotiza: 20 salarios mínimos en AFP y 10 en SFS. Null: sin tope. */
export type TopesTss = { afp: TextoMonto | null; sfs: TextoMonto | null };

/**
 * Sueldo bruto mensual → neto, con AFP, SFS e ISR (escala anual del año). Los porcentajes,
 * los topes y la escala vienen de public.parametros_fiscales, nunca del código.
 */
export function sueldoNeto(
  brutoMensual: TextoMonto,
  escala: readonly TramoIsr[],
  afpPct: number,
  sfsPct: number,
  topes: TopesTss = { afp: null, sfs: null },
) {
  const bruto = c(brutoMensual);
  const cotiza = (tope: TextoMonto | null) => (tope === null ? bruto : Math.min(bruto, c(tope)));
  const afp = Math.round((cotiza(topes.afp) * afpPct) / 100);
  const sfs = Math.round((cotiza(topes.sfs) * sfsPct) / 100);
  const anual = (bruto - afp - sfs) * 12;
  let isrAnual = 0;
  for (const tr of escala) {
    const desde = c(tr.desde);
    const hasta = tr.hasta === null ? Infinity : c(tr.hasta);
    if (anual >= desde && anual <= hasta) {
      // La DGII expresa cada tramo como fijo + tasa sobre el excedente del límite anterior.
      const base = desde > 0 ? desde - 1 : 0;
      isrAnual = c(tr.fijo) + ((anual - base) * Number(tr.tasa)) / 100;
      break;
    }
  }
  const isr = Math.max(Math.round(isrAnual / 12), 0);
  return {
    bruto: t(bruto),
    afp: t(afp),
    sfs: t(sfs),
    isr: t(isr),
    neto: t(bruto - afp - sfs - isr),
  };
}
