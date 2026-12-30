// Lógica pura del área Plan: periodos, presupuesto, metas, SAN y regalía. Sin interfaz y sin
// servidor, para poder probarla. El dinero va siempre como texto decimal o centavos enteros.
import {
  aCentavos,
  calendarioSan,
  ORGANIZADOR,
  type RondaExtra,
  comparar,
  deCentavos,
  esCero,
  estadoMeta,
  fechas,
  leerEntrada,
  multiplicar,
  restar,
  type EstadoMeta,
  type Fecha,
  type TextoMonto,
} from '@koontar/core';

// ------------------------------------------------------------------ periodos

/** 'AAAA-MM' de una fecha. */
export function periodoDe(f: Fecha): string {
  return f.slice(0, 7);
}

/** 'AAAA-MM' → 'AAAA-MM-01' (lo que esperan las funciones del servidor). */
export function inicioPeriodo(periodo: string): Fecha {
  return `${periodo}-01`;
}

export function finPeriodo(periodo: string): Fecha {
  return fechas.finDeMes(inicioPeriodo(periodo));
}

export function moverPeriodo(periodo: string, n: number): string {
  return periodoDe(fechas.sumarMeses(inicioPeriodo(periodo), n));
}

/** "enero 2027" con mayúscula inicial. */
export function nombrePeriodo(periodo: string): string {
  const n = fechas.nombreMes(inicioPeriodo(periodo));
  return n.charAt(0).toUpperCase() + n.slice(1);
}

export function esPeriodo(texto: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(texto);
}

// ------------------------------------------------------------------ presupuesto

/**
 * Lo que queda por asignar en base cero: ingreso esperado menos lo asignado. Sin ingreso
 * esperado, se usa lo que el servidor calcula con lo que ya entró.
 */
export function porAsignar(
  ingresoEsperado: TextoMonto | null,
  planificado: TextoMonto,
  delServidor: TextoMonto,
): TextoMonto {
  if (ingresoEsperado === null || ingresoEsperado === '') return delServidor;
  return restar(ingresoEsperado, planificado);
}

/** Lo que se puede gastar en una línea (asignado más arrastre). */
export function totalLinea(planificado: TextoMonto, arrastre: TextoMonto): TextoMonto {
  return deCentavos(aCentavos(planificado) + aCentavos(arrastre));
}

/** Promedio exacto de varios montos (división entera de centavos, redondeo hacia abajo). */
export function promedio(montos: readonly TextoMonto[]): TextoMonto {
  if (montos.length === 0) return '0.00';
  let total = 0n;
  for (const m of montos) total += aCentavos(m);
  return deCentavos(total / BigInt(montos.length));
}

/**
 * Gasto mensual típico para sugerir el fondo de emergencia: el promedio de los meses ya
 * terminados que tuvieron gastos. Null si aún no hay ninguno.
 */
export function gastoMensualTipico(
  serie: readonly { mes: Fecha; gastos: TextoMonto }[],
  hoy: Fecha,
): TextoMonto | null {
  const actual = periodoDe(hoy);
  const meses = serie
    .filter((s) => periodoDe(s.mes) !== actual && !esCero(s.gastos))
    .map((s) => s.gastos);
  return meses.length ? promedio(meses) : null;
}

// ------------------------------------------------------------------ metas

export type TipoMetaUI = 'emergencia' | 'viaje' | 'compra' | 'deuda' | 'otro';

export const TIPOS_META: readonly {
  valor: TipoMetaUI;
  etiqueta: string;
  icono: string;
  nombre: string;
  db: 'emergencia' | 'general';
}[] = [
  {
    valor: 'emergencia',
    etiqueta: 'Fondo de emergencia',
    icono: 'shield-check',
    nombre: 'Fondo de emergencia',
    db: 'emergencia',
  },
  { valor: 'viaje', etiqueta: 'Viaje', icono: 'airplane', nombre: 'Viaje', db: 'general' },
  { valor: 'compra', etiqueta: 'Compra', icono: 'shopping-cart', nombre: '', db: 'general' },
  {
    valor: 'deuda',
    etiqueta: 'Salir de una deuda',
    icono: 'hand-coins',
    nombre: 'Salir de deudas',
    db: 'general',
  },
  { valor: 'otro', etiqueta: 'Otra', icono: 'target', nombre: '', db: 'general' },
];

export function tipoMeta(valor: string | undefined): TipoMetaUI {
  return TIPOS_META.some((x) => x.valor === valor) ? (valor as TipoMetaUI) : 'otro';
}

export const ESTADO_META: Record<
  EstadoMeta,
  { texto: string; tono: 'exito' | 'primario' | 'aviso' | 'neutro' }
> = {
  completada: { texto: 'Completada', tono: 'exito' },
  adelantada: { texto: 'Vas adelantado', tono: 'exito' },
  a_tiempo: { texto: 'Vas a tiempo', tono: 'primario' },
  en_riesgo: { texto: 'Vas atrasado', tono: 'aviso' },
  sin_fecha: { texto: 'Sin fecha límite', tono: 'neutro' },
};

/** Fecha límite a partir de un atajo ("6 meses") o de lo escrito. */
export function fechaLimite(
  atajo: 'ninguna' | '3' | '6' | '12' | 'otra',
  escrita: string,
  hoy: Fecha,
): Fecha | null {
  if (atajo === 'ninguna') return null;
  if (atajo === 'otra') return fechas.esFecha(escrita.trim()) ? escrita.trim() : null;
  return fechas.sumarMeses(hoy, Number(atajo));
}

export type FormularioMeta = {
  nombre: string;
  objetivo: string;
  fecha: Fecha | null;
  fechaEscrita?: string;
  atajoFecha?: string;
  inicial?: string;
};

export function validarMeta(
  f: FormularioMeta,
  hoy: Fecha,
  apartado: TextoMonto = '0',
): Partial<Record<'nombre' | 'objetivo' | 'fecha' | 'inicial', string>> {
  const e: Partial<Record<'nombre' | 'objetivo' | 'fecha' | 'inicial', string>> = {};
  const nombre = f.nombre.trim();
  if (!nombre) e.nombre = 'Ponle un nombre a tu meta.';
  else if (nombre.length > 40) e.nombre = 'El nombre puede tener hasta 40 caracteres.';
  const objetivo = leerEntrada(f.objetivo);
  if (!objetivo || comparar(objetivo, '0') <= 0) e.objetivo = 'Escribe cuánto quieres juntar.';
  if (f.atajoFecha === 'otra' && !f.fecha) e.fecha = 'Escribe la fecha así: AAAA-MM-DD.';
  else if (f.fecha && f.fecha <= hoy) e.fecha = 'La fecha límite tiene que ser después de hoy.';
  if (f.inicial && f.inicial.trim() !== '') {
    const ini = leerEntrada(f.inicial);
    if (!ini || comparar(ini, '0') <= 0) e.inicial = 'Ese monto no es válido.';
    else if (objetivo && comparar(deCentavos(aCentavos(ini) + aCentavos(apartado)), objetivo) > 0)
      e.inicial = 'Es más de lo que quieres juntar.';
  }
  return e;
}

/** Cuánto apartar cada mes para llegar a la fecha (null sin fecha o sin monto). */
export function aporteMensual(
  objetivo: string,
  apartado: TextoMonto,
  fecha: Fecha | null,
  creada: Fecha,
  hoy: Fecha,
): TextoMonto | null {
  const o = leerEntrada(objetivo);
  if (!o || !fecha || fecha <= hoy || comparar(o, '0') <= 0) return null;
  return estadoMeta({
    objetivo: o,
    apartado,
    creada,
    fechaObjetivo: fecha,
    hoy,
    frecuencia: 'mensual',
  }).aportePorPeriodo;
}

// ------------------------------------------------------------------ SAN

export type FrecuenciaSan = 'semanal' | 'quincenal' | 'mensual';

export type FormularioSan = {
  nombre: string;
  cuota: string;
  frecuencia: FrecuenciaSan;
  fechaInicio: string;
  participantes: number;
  miTurno: number | null;
  organizo: boolean;
  /** La ronda que se queda quien organiza. */
  extra: RondaExtra;
  nombres: string[];
  /** Ya empezó: cuántas rondas pasaron y cuándo es la próxima. Null si es nuevo. */
  empezado: { van: string; proxima: string } | null;
  /** Mis cuotas ya pagadas; null si estoy al día. */
  pagadas: string | null;
  recibido: boolean;
  cobrada: boolean;
};

/** La fecha de la primera ronda de un SAN que ya va por la mitad, contando hacia atrás. */
export function inicioDesde(proxima: Fecha, frecuencia: FrecuenciaSan, van: number): Fecha {
  if (frecuencia === 'semanal') return fechas.sumarDias(proxima, -7 * van);
  if (frecuencia === 'mensual') return fechas.sumarMeses(proxima, -van);
  let d = fechas.alinearQuincena(proxima);
  // Un día antes de la quincena y se alinea: del 30 al 15, y del 15 al fin del mes anterior.
  for (let i = 0; i < van; i++) d = fechas.alinearQuincena(fechas.sumarDias(d, -16));
  return d;
}

/** Lo que ya pasó de un SAN: rondas, mis cuotas por pagar hasta hoy y qué ya se cobró. */
export function pasadoSan(f: FormularioSan, hoy: Fecha) {
  const inicio = inicioSan(f);
  const nada = { van: 0, mias: 0, pagadas: 0, meToco: false, organizadorCobro: false };
  if (!fechas.esFecha(inicio) || f.participantes < 2) return nada;
  // Si dijo cuántas van, vale lo que dijo: la de hoy puede estar pagada o no.
  const dichas = f.empezado ? Number(f.empezado.van) || 0 : null;
  const rondas = calendarioSan(inicio, f.frecuencia, f.participantes, f.extra).filter((r) =>
    dichas === null ? r.fecha < hoy : r.ronda <= dichas,
  );
  const van = rondas.length;
  if (van === 0) return nada;
  const mias = f.miTurno
    ? rondas.filter((r) => !(f.organizo && r.recibe === ORGANIZADOR)).length
    : 0;
  return {
    van,
    mias,
    pagadas: f.pagadas === null ? mias : Math.min(Number(f.pagadas) || 0, mias),
    meToco: f.miTurno !== null && rondas.some((r) => r.recibe === f.miTurno),
    organizadorCobro: f.organizo && rondas.some((r) => r.recibe === ORGANIZADOR),
  };
}

export function validarSan(
  f: FormularioSan,
  hoy: Fecha,
): Partial<
  Record<
    'nombre' | 'cuota' | 'fechaInicio' | 'participantes' | 'miTurno' | 'van' | 'proxima',
    string
  >
> {
  const e: ReturnType<typeof validarSan> = {};
  const nombre = f.nombre.trim();
  if (!nombre) e.nombre = 'Ponle un nombre al SAN.';
  else if (nombre.length > 40) e.nombre = 'El nombre puede tener hasta 40 caracteres.';
  const cuota = leerEntrada(f.cuota);
  if (!cuota || comparar(cuota, '0') <= 0) e.cuota = 'Escribe cuánto es cada cuota.';
  if (f.empezado) {
    const total = f.participantes + (f.extra ? 1 : 0);
    const van = Number(f.empezado.van);
    if (!van || van < 1) e.van = 'Escribe cuántas rondas pasaron.';
    else if (van >= total) e.van = `Este SAN tiene ${total} rondas: ya habría terminado.`;
    if (!fechas.esFecha(f.empezado.proxima.trim())) e.proxima = 'Elige cuándo es la próxima.';
    else if (f.empezado.proxima.trim() < hoy) e.proxima = 'La próxima no puede ser antes de hoy.';
  } else if (!fechas.esFecha(f.fechaInicio.trim()))
    e.fechaInicio = 'Elige la fecha de la primera ronda.';
  if (!Number.isInteger(f.participantes) || f.participantes < 2 || f.participantes > 60)
    e.participantes = 'Un SAN tiene entre 2 y 60 participantes.';
  if (f.miTurno === null && !f.organizo)
    e.miTurno = 'Elige tu turno. Si solo organizas, márcalo arriba.';
  else if (f.miTurno !== null && (f.miTurno < 1 || f.miTurno > f.participantes))
    e.miTurno = 'Ese turno no existe.';
  return e;
}

/** Los turnos cuyo nombre se pide: los ya escritos y el siguiente vacío, sin contar el mío. */
export function turnosANombrar(
  f: Pick<FormularioSan, 'participantes' | 'miTurno' | 'nombres'>,
  todos: boolean,
): number[] {
  const turnos = Array.from({ length: f.participantes }, (_, i) => i + 1).filter(
    (n) => n !== f.miTurno,
  );
  if (todos) return turnos;
  let ultimo = -1;
  turnos.forEach((n, i) => {
    if ((f.nombres[n - 1] ?? '').trim()) ultimo = i;
  });
  return turnos.slice(0, ultimo + 2);
}

/** Lo que recibe quien cobra un turno: la cuota por la cantidad de participantes. */
export function montoTurno(cuota: TextoMonto, participantes: number): TextoMonto {
  return multiplicar(cuota, String(participantes));
}

/** La fecha real de la primera ronda: un SAN quincenal se paga el 15 y el 30. */
export function inicioSan(
  f: Pick<FormularioSan, 'fechaInicio' | 'frecuencia' | 'empezado'>,
): string {
  if (f.empezado) {
    const p = f.empezado.proxima.trim();
    const van = Number(f.empezado.van) || 0;
    return fechas.esFecha(p) ? inicioDesde(p, f.frecuencia, van) : '';
  }
  const d = f.fechaInicio.trim();
  return f.frecuencia === 'quincenal' && fechas.esFecha(d) ? fechas.alinearQuincena(d) : d;
}

/** Cuerpo para crear_san. */
export function cuerpoSan(f: FormularioSan, espacioId: string, hoy: Fecha) {
  const antes = pasadoSan(f, hoy);
  const nombres = Array.from({ length: f.participantes }, (_, i) => (f.nombres[i] ?? '').trim());
  return {
    espacio_id: espacioId,
    nombre: f.nombre.trim(),
    cuota: leerEntrada(f.cuota),
    frecuencia: f.frecuencia,
    fecha_inicio: inicioSan(f),
    participantes: f.participantes,
    mi_turno: f.miTurno,
    organizo: f.organizo,
    ronda_extra: f.extra,
    nombres,
    ...(antes.van > 0
      ? {
          van: antes.van,
          pagadas: antes.pagadas,
          recibido: antes.meToco && f.recibido,
          cobrada: antes.organizadorCobro && f.cobrada,
        }
      : null),
  };
}

export type EstadoRonda = 'pagada' | 'vencida' | 'pendiente' | 'sin_turno' | 'mia';

/** Lo que cobra quien organiza en su ronda: la cuota de todos menos la suya. */
export function montoOrganizador(
  cuota: TextoMonto,
  participantes: number,
  miTurno: number | null,
): TextoMonto {
  return multiplicar(cuota, String(participantes - (miTurno === null ? 0 : 1)));
}

/** El estado de mi cuota en cada ronda. */
export function misRondas(
  inicio: Fecha,
  frecuencia: FrecuenciaSan,
  participantes: number,
  miTurno: number | null,
  pagos: readonly { ronda: number; turno: number }[],
  hoy: Fecha,
  extra: RondaExtra = null,
  organizo = false,
) {
  return calendarioSan(inicio, frecuencia, participantes, extra).map((r) => {
    const pagada =
      miTurno !== null && pagos.some((p) => p.ronda === r.ronda && p.turno === miTurno);
    const estado: EstadoRonda =
      r.recibe === ORGANIZADOR && organizo
        ? 'mia'
        : miTurno === null
          ? 'sin_turno'
          : pagada
            ? 'pagada'
            : r.fecha <= hoy
              ? 'vencida'
              : 'pendiente';
    return { ...r, estado, pagadosRonda: pagos.filter((p) => p.ronda === r.ronda).length };
  });
}

/** La ronda que toca pagar ahora: la primera mía sin pagar (vencida o próxima). */
export function rondaPorPagar(rondas: ReturnType<typeof misRondas>): number | null {
  return rondas.find((r) => r.estado === 'vencida' || r.estado === 'pendiente')?.ronda ?? null;
}

// ------------------------------------------------------------------ regalía

/**
 * Meses trabajados en el año hasta una fecha de corte, contando el mes de entrada (y el
 * de salida) por la parte de días trabajados. Ej.: entrar el 16 de marzo = 9.52 meses.
 */
export function mesesTrabajados(ingreso: Fecha, corte: Fecha): number {
  if (ingreso > corte) return 0;
  const a = fechas.partes(ingreso);
  const b = fechas.partes(corte);
  const anio = b.anio;
  const desde = a.anio < anio ? fechas.crear(anio, 1, 1) : ingreso;
  const d = fechas.partes(desde);
  if (d.mes === b.mes) {
    return Math.round(((b.dia - d.dia + 1) / fechas.diasDelMes(anio, d.mes)) * 100) / 100;
  }
  const primero = (fechas.diasDelMes(anio, d.mes) - d.dia + 1) / fechas.diasDelMes(anio, d.mes);
  const ultimo = b.dia / fechas.diasDelMes(anio, b.mes);
  const completos = b.mes - d.mes - 1;
  return Math.min(12, Math.round((primero + completos + ultimo) * 100) / 100);
}

/** Fecha límite legal de pago de la regalía (20 de diciembre del año). */
export function limiteRegalia(anio: number): Fecha {
  return fechas.crear(anio, 12, 20);
}
