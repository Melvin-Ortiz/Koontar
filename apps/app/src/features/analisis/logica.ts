// Lógica pura de Análisis: periodos, comparación de categorías, "¿Llego a fin de mes?" y
// lectura de los parámetros fiscales para el sueldo neto. Sin interfaz y sin floats en el dinero.
import {
  aCentavos,
  comparar,
  deCentavos,
  fechas,
  multiplicar,
  proyectar,
  sueldoNeto,
  type TopesTss,
  type Fecha,
  type PuntoFlujo,
  type TextoMonto,
  type TramoIsr,
} from '@koontar/core';

// ------------------------------------------------------------------ periodos

export type Periodo = 'mes' | '3m' | '6m' | '12m';

export const PERIODOS: readonly { valor: Periodo; etiqueta: string }[] = [
  { valor: 'mes', etiqueta: 'Mes' },
  { valor: '3m', etiqueta: '3 meses' },
  { valor: '6m', etiqueta: '6 meses' },
  { valor: '12m', etiqueta: '1 año' },
];

export function mesesDe(p: Periodo): number {
  return { mes: 1, '3m': 3, '6m': 6, '12m': 12 }[p];
}

/** El rango del periodo (hasta hoy) y el periodo anterior de igual número de meses, completo. */
export function rango(p: Periodo, hoy: Fecha) {
  const n = mesesDe(p);
  const desde = fechas.inicioDeMes(fechas.sumarMeses(fechas.inicioDeMes(hoy), -(n - 1)));
  const antDesde = fechas.sumarMeses(desde, -n);
  const antHasta = fechas.sumarDias(desde, -1);
  return { desde, hasta: hoy, antDesde, antHasta, meses: n };
}

/** Cómo se nombra el periodo anterior en una frase ("el mes pasado", "los 3 meses anteriores"). */
export function nombreAnterior(p: Periodo): string {
  return p === 'mes' ? 'el mes pasado' : `los ${mesesDe(p)} meses anteriores`;
}

// ------------------------------------------------------------------ categorías

type FilaResumen = {
  categoria_id: string;
  padre_id: string | null;
  tipo: 'gasto' | 'ingreso';
  total: TextoMonto;
};

export type Comparada = { categoria_id: string; total: TextoMonto; anterior: TextoMonto };

/** Suma por categoría principal (las subcategorías cuentan en su padre) y ordena de mayor a menor. */
export function compararCategorias(
  actual: readonly FilaResumen[],
  anterior: readonly FilaResumen[],
  tipo: 'gasto' | 'ingreso' = 'gasto',
): Comparada[] {
  const suma = (filas: readonly FilaResumen[]) => {
    const m = new Map<string, bigint>();
    for (const f of filas) {
      if (f.tipo !== tipo) continue;
      const clave = f.padre_id ?? f.categoria_id;
      m.set(clave, (m.get(clave) ?? 0n) + aCentavos(f.total));
    }
    return m;
  };
  const a = suma(actual);
  const b = suma(anterior);
  return [...a.entries()]
    .filter(([, v]) => v !== 0n)
    .map(([id, v]) => ({
      categoria_id: id,
      total: deCentavos(v),
      anterior: deCentavos(b.get(id) ?? 0n),
    }))
    .sort((x, y) => comparar(y.total, x.total));
}

export type Variacion = { direccion: 'sube' | 'baja' | 'igual' | 'nuevo'; pct: number | null };

/** Cambio de un total contra el anterior, en porcentaje entero (solo para mostrar). */
export function variacion(actual: TextoMonto, anterior: TextoMonto): Variacion {
  const a = aCentavos(actual);
  const b = aCentavos(anterior);
  if (b === 0n) return { direccion: a === 0n ? 'igual' : 'nuevo', pct: null };
  const pct = Number(((a - b) * 1000n) / (b < 0n ? -b : b)) / 10;
  const redondo = Math.round(pct);
  if (redondo === 0) return { direccion: 'igual', pct: 0 };
  return { direccion: redondo > 0 ? 'sube' : 'baja', pct: Math.abs(redondo) };
}

/** Frase corta para la variación: "12 % más que el mes pasado". */
export function fraseVariacion(v: Variacion, anterior: string): string {
  if (v.direccion === 'nuevo') return `No tuviste gastos aquí en ${anterior}.`;
  if (v.direccion === 'igual') return `Casi igual que ${anterior}.`;
  return `${v.pct} % ${v.direccion === 'sube' ? 'más' : 'menos'} que ${anterior}.`;
}

// ------------------------------------------------------------------ fin de mes

export type EventoFlujo = {
  fecha: Fecha;
  tipo: string;
  titulo: string;
  monto: TextoMonto | null;
  moneda: string;
};

export type EntradaFinDeMes = {
  /** Lo que hay hoy en cuentas disponibles, menos lo apartado en metas. */
  saldo: TextoMonto;
  /** Eventos programados (cobros sin monto, recurrentes con signo, cuotas). */
  eventos: readonly EventoFlujo[];
  hoy: Fecha;
  monedaBase: string;
  tasas?: Record<string, string>;
  /** Lo que esperas que entre en el mes completo (presupuesto, salario o promedio). */
  ingresoEsperadoMes: TextoMonto | null;
  /**
   * Cuántas veces cobras en un mes, si se sabe. Lo que falta por entrar no pasa de los cobros que
   * quedan: quien empieza el día 29 y cobra el 30 espera una quincena, no el sueldo entero.
   */
  cobrosPorMes?: number | null;
  /** Lo que ya entró este mes. */
  ingresosDelMes: TextoMonto;
  /** Gasto mensual promedio de los últimos meses. */
  gastoPromedio: TextoMonto;
  /** Lo que ya gastaste este mes. */
  gastosDelMes: TextoMonto;
};

export type FinDeMes = {
  puntos: PuntoFlujo[];
  final: TextoMonto;
  minimo: TextoMonto;
  fechaMinimo: Fecha;
  quedaNegativo: boolean;
  /** Ingreso que aún falta por entrar y se reparte entre los cobros que quedan. */
  ingresoPendiente: TextoMonto;
  /** Pagos programados que quedan en el mes (negativo). */
  comprometido: TextoMonto;
  /** Gasto del día a día que se estima para lo que queda del mes. */
  gastoEstimado: TextoMonto;
  diasRestantes: number;
};

const max0 = (c: bigint) => (c > 0n ? c : 0n);

function enBase(e: EventoFlujo, base: string, tasas: Record<string, string>): bigint | null {
  if (e.monto === null || e.monto === undefined) return null;
  const m = String(e.monto);
  if (e.moneda === base) return aCentavos(m);
  const t = tasas[e.moneda];
  return t ? aCentavos(multiplicar(m, String(t))) : null;
}

/**
 * "¿Llego a fin de mes?": parte del saldo de hoy, suma los eventos que quedan, reparte el
 * ingreso que falta entre los cobros que quedan y el gasto de día a día que se espera
 * (promedio del mes menos lo ya gastado y lo ya programado) entre los días que faltan.
 */
export function finDeMes(e: EntradaFinDeMes): FinDeMes {
  const tasas = e.tasas ?? {};
  const fin = fechas.finDeMes(e.hoy);
  // La base devuelve los montos como número o texto: se normalizan a texto.
  const delMes = e.eventos
    .filter((x) => x.fecha >= e.hoy && x.fecha <= fin)
    .map((x) => ({
      ...x,
      monto: x.monto === null || x.monto === undefined ? null : String(x.monto),
    }));

  let positivos = 0n;
  let negativos = 0n;
  for (const x of delMes) {
    const c = enBase(x, e.monedaBase, tasas);
    if (c === null) continue;
    if (c > 0n) positivos += c;
    else negativos += c;
  }

  const esperado = e.ingresoEsperadoMes ? aCentavos(e.ingresoEsperadoMes) : 0n;
  const cobros = delMes.filter((x) => x.tipo === 'cobro' && !x.monto);
  const sinEntrar = max0(esperado - aCentavos(e.ingresosDelMes) - positivos);
  const porCobrar = e.cobrosPorMes
    ? (esperado * BigInt(cobros.length)) / BigInt(e.cobrosPorMes)
    : sinEntrar;
  const pendiente = porCobrar < sinEntrar ? porCobrar : sinEntrar;

  const eventos: EventoFlujo[] = delMes.filter((x) => !(x.tipo === 'cobro' && !x.monto));
  if (pendiente > 0n) {
    if (cobros.length > 0) {
      const parte = pendiente / BigInt(cobros.length);
      cobros.forEach((c, i) => {
        const monto =
          i === cobros.length - 1 ? pendiente - parte * BigInt(cobros.length - 1) : parte;
        eventos.push({ ...c, monto: deCentavos(monto), moneda: e.monedaBase });
      });
    }
  }

  const diasRestantes = fechas.diasEntre(e.hoy, fin);
  const variable = max0(aCentavos(e.gastoPromedio) - aCentavos(e.gastosDelMes) + negativos);
  if (variable > 0n && diasRestantes > 0) {
    const porDia = variable / BigInt(diasRestantes);
    for (let i = 1; i <= diasRestantes; i++) {
      const monto = i === diasRestantes ? variable - porDia * BigInt(diasRestantes - 1) : porDia;
      eventos.push({
        fecha: fechas.sumarDias(e.hoy, i),
        tipo: 'estimado',
        titulo: 'Gasto del día a día',
        monto: deCentavos(-monto),
        moneda: e.monedaBase,
      });
    }
  }

  const ingresoSinFecha = cobros.length === 0 ? pendiente : 0n;
  const r = proyectar(e.saldo, eventos, e.hoy, fin, e.monedaBase, tasas);
  const ultimo = r.puntos[r.puntos.length - 1]?.saldo ?? e.saldo;
  const finalConIngreso = deCentavos(aCentavos(ultimo) + ingresoSinFecha);
  return {
    puntos: r.puntos,
    final: finalConIngreso,
    minimo: r.minimo,
    fechaMinimo: r.fechaMinimo,
    quedaNegativo: r.quedaNegativo,
    ingresoPendiente: deCentavos(pendiente),
    comprometido: deCentavos(negativos),
    gastoEstimado: deCentavos(diasRestantes > 0 ? variable : 0n),
    diasRestantes,
  };
}

/** Los cobros de un mes según cada cuánto se cobra; `null` cuando no hay un ritmo. */
export function cobrosPorMes(frecuencia: string): number | null {
  return { semanal: 4, quincenal: 2, mensual: 1 }[frecuencia] ?? null;
}

/** Lo que se espera en cada cobro, o `null` si no se sabe el sueldo o no hay un ritmo. */
export function montoPorCobro(
  salario: TextoMonto | null | undefined,
  frecuencia: string,
): TextoMonto | null {
  const n = cobrosPorMes(frecuencia);
  return salario && n ? deCentavos(aCentavos(String(salario)) / BigInt(n)) : null;
}

/**
 * Qué falta para poder contestar "¿Llego a fin de mes?". Hace falta algo que entre o que ya esté, y
 * alguna idea de lo que sale: sin eso, "sí, llegas" con todo en cero no significa nada.
 */
export function faltaParaSaber(d: {
  saldo: TextoMonto;
  ingreso: TextoMonto | null;
  gastoPromedio: TextoMonto;
  gastosDelMes: TextoMonto;
  comprometido: TextoMonto;
}): ('ingreso' | 'saldo' | 'gastos')[] | null {
  const hay = (m: TextoMonto | null) => m !== null && aCentavos(m) !== 0n;
  const conDinero = hay(d.saldo) || hay(d.ingreso);
  const conGastos = hay(d.gastoPromedio) || hay(d.gastosDelMes) || hay(d.comprometido);
  if (conDinero && conGastos) return null;
  return [
    ...(hay(d.ingreso) ? [] : (['ingreso'] as const)),
    ...(hay(d.saldo) ? [] : (['saldo'] as const)),
    ...(conGastos ? [] : (['gastos'] as const)),
  ];
}

/** Lo gastado cada día del mes en curso, con los días que faltan marcados. */
export function gastoPorDia(
  historia: readonly { tipo: string; fecha: Fecha; base: TextoMonto }[],
  hoy: Fecha,
): { fecha: Fecha; valor: TextoMonto; futuro: boolean }[] {
  const inicio = fechas.inicioDeMes(hoy);
  const fin = fechas.finDeMes(hoy);
  const suma = new Map<string, bigint>();
  for (const h of historia) {
    if (h.tipo !== 'gasto' || h.fecha < inicio || h.fecha > hoy) continue;
    const c = aCentavos(h.base);
    suma.set(h.fecha, (suma.get(h.fecha) ?? 0n) + (c < 0n ? -c : c));
  }
  const dias: { fecha: Fecha; valor: TextoMonto; futuro: boolean }[] = [];
  for (let f = inicio; f <= fin; f = fechas.sumarDias(f, 1))
    dias.push({ fecha: f, valor: deCentavos(suma.get(f) ?? 0n), futuro: f > hoy });
  return dias;
}

/** Ingreso esperado del mes: lo del presupuesto, si no el salario, si no el promedio. */
export function ingresoEsperado(
  presupuesto: TextoMonto | null | undefined,
  salario: TextoMonto | null | undefined,
  promedio: TextoMonto | null | undefined,
): { monto: TextoMonto | null; fuente: 'presupuesto' | 'salario' | 'promedio' | null } {
  if (presupuesto && aCentavos(presupuesto) > 0n)
    return { monto: presupuesto, fuente: 'presupuesto' };
  if (salario && aCentavos(salario) > 0n) return { monto: salario, fuente: 'salario' };
  if (promedio && aCentavos(promedio) > 0n) return { monto: promedio, fuente: 'promedio' };
  return { monto: null, fuente: null };
}

/** La tasa más reciente de cada moneda (las filas vienen de la más nueva a la más vieja). */
export function tasasVigentes(
  filas: readonly { moneda: string; fecha: Fecha; tasa: string }[],
): Record<string, string> {
  const r: Record<string, string> = {};
  const fecha: Record<string, string> = {};
  for (const f of filas) {
    if (!fecha[f.moneda] || f.fecha > fecha[f.moneda]!) {
      fecha[f.moneda] = f.fecha;
      r[f.moneda] = String(f.tasa);
    }
  }
  return r;
}

// ------------------------------------------------------------------ sueldo neto

export type ParametrosSueldo = {
  escala: TramoIsr[];
  afp: number;
  sfs: number;
  topes: TopesTss;
};

/** Lee la escala del ISR, los porcentajes de AFP y SFS y sus topes de parametros_fiscales. */
export function leerParametros(
  filas: readonly { clave: string; valor: unknown }[],
): ParametrosSueldo | null {
  const por = new Map(filas.map((f) => [f.clave, f.valor]));
  const escala = por.get('isr_escala');
  const afp = Number(por.get('afp_empleado_pct'));
  const sfs = Number(por.get('sfs_empleado_pct'));
  if (!Array.isArray(escala) || !Number.isFinite(afp) || !Number.isFinite(sfs)) return null;
  const tramos = escala
    .filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null)
    .map((x) => ({
      desde: String(x.desde ?? '0'),
      hasta: x.hasta === null || x.hasta === undefined ? null : String(x.hasta),
      fijo: String(x.fijo ?? '0'),
      tasa: String(x.tasa ?? '0'),
    }));
  if (tramos.length === 0) return null;
  const tope = (clave: string) => {
    const v = por.get(clave);
    return typeof v === 'string' && /^\d+(\.\d{1,2})?$/.test(v) ? v : null;
  };
  return {
    escala: tramos,
    afp,
    sfs,
    topes: { afp: tope('afp_tope_mensual'), sfs: tope('sfs_tope_mensual') },
  };
}

/** Sueldo neto mensual y por quincena (la quincena se redondea a centavos). */
export function calcularSueldo(bruto: TextoMonto, p: ParametrosSueldo) {
  const r = sueldoNeto(bruto, p.escala, p.afp, p.sfs, p.topes);
  const neto = aCentavos(r.neto);
  const quincena = (neto + 1n) / 2n;
  const descuentos = deCentavos(aCentavos(r.afp) + aCentavos(r.sfs) + aCentavos(r.isr));
  return { ...r, quincena: deCentavos(quincena), descuentos };
}
