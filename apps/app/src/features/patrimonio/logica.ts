// Lógica pura del área Patrimonio: grupos de cuentas, patrimonio neto, plan de deudas,
// formulario de cuenta y cálculos por tipo. Nada de dinero pasa por floats: todo es texto
// decimal o centavos enteros (@koontar/core).
import {
  aCentavos,
  CAPITAL_MINIMO_PCT,
  comparar,
  costoDelMinimo,
  cuotaFija,
  deCentavos,
  esCero,
  fechas,
  leerEntrada,
  multiplicar,
  normalizar,
  minimoTarjeta,
  pisoDelMinimo,
  planDeSalida,
  redito,
  restar,
  sumar,
  TASA_TARJETA_USUAL,
  tablaAmortizacion,
  type Cuota,
  type DeudaPlan,
  type Fecha,
  type ResultadoPlan,
  type TextoMonto,
} from '@koontar/core';

import type { Cuenta, TipoCuenta } from '@/lib/tipos';

// ------------------------------------------------------------------ lectura segura

/**
 * El servidor devuelve algunos `numeric` como número JSON (tablas y funciones que devuelven
 * filas) y otros como texto. Aquí todo se vuelve texto decimal antes de tocarlo.
 */
export function aTexto(x: unknown): string | null {
  if (x === null || x === undefined || x === '') return null;
  if (typeof x === 'number') return Number.isFinite(x) ? String(x) : null;
  if (typeof x === 'string') return x.trim();
  return null;
}

/** Texto decimal de dos decimales; '0' si no es un monto. */
export function monto(x: unknown): TextoMonto {
  const s = aTexto(x);
  if (s === null) return '0.00';
  try {
    return normalizar(s);
  } catch {
    try {
      // Más de dos decimales (tasas de cambio aplicadas): se redondea a centavos.
      const m = aCentavos(s.replace(/(\.\d{0,8}).*$/, '$1'), 8);
      const neg = m < 0n;
      const a = neg ? -m : m;
      const r = (a + 500_000n) / 1_000_000n;
      return deCentavos(neg ? -r : r);
    } catch {
      return '0.00';
    }
  }
}

/** Monto o null (para columnas opcionales). */
export function montoONulo(x: unknown): TextoMonto | null {
  return aTexto(x) === null ? null : monto(x);
}

/** Porcentaje o tasa como número (solo para cálculos con tasas, nunca para sumar dinero). */
export function numero(x: unknown): number | null {
  const s = aTexto(x);
  if (s === null) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export const abs = (m: TextoMonto): TextoMonto => (m.startsWith('-') ? m.slice(1) : m);

// ------------------------------------------------------------------ tipos de cuenta

export const PASIVOS: readonly TipoCuenta[] = ['tarjeta', 'prestamo', 'otra_deuda'];
export const esPasivo = (tipo: TipoCuenta) => PASIVOS.includes(tipo);

export type InfoTipo = { tipo: TipoCuenta; nombre: string; icono: string; explicacion: string };

/** Tipos que se crean desde "Nueva cuenta" (el SAN se crea desde Plan, con sus turnos). */
export const TIPOS: readonly InfoTipo[] = [
  {
    tipo: 'efectivo',
    nombre: 'Efectivo',
    icono: 'money',
    explicacion: 'Encima o en casa',
  },
  {
    tipo: 'banco',
    nombre: 'Cuenta corriente',
    icono: 'bank',
    explicacion: 'Nómina y día a día',
  },
  {
    tipo: 'ahorro',
    nombre: 'Cuenta de ahorro',
    icono: 'piggy-bank',
    explicacion: 'Banco o cooperativa',
  },
  {
    tipo: 'tarjeta',
    nombre: 'Tarjeta de crédito',
    icono: 'credit-card',
    explicacion: 'Pagas después del corte',
  },
  {
    tipo: 'prestamo',
    nombre: 'Préstamo',
    icono: 'percent',
    explicacion: 'Personal, carro o casa',
  },
  {
    tipo: 'otra_deuda',
    nombre: 'Otra deuda',
    icono: 'handshake',
    explicacion: 'A una persona o tienda',
  },
  {
    tipo: 'certificado',
    nombre: 'Certificado financiero',
    icono: 'vault',
    explicacion: 'A plazo fijo, paga intereses',
  },
  {
    tipo: 'inversion',
    nombre: 'Inversión',
    icono: 'chart-line-up',
    explicacion: 'Fondos, acciones, bonos',
  },
  {
    tipo: 'bien',
    nombre: 'Propiedad',
    icono: 'house',
    explicacion: 'Casa, carro, solar',
  },
];

export const NOMBRE_TIPO: Record<TipoCuenta, string> = {
  ...(Object.fromEntries(TIPOS.map((x) => [x.tipo, x.nombre])) as Record<TipoCuenta, string>),
  san: 'SAN',
  por_cobrar: 'Te debe',
};

export const ICONO_TIPO: Record<TipoCuenta, string> = {
  ...(Object.fromEntries(TIPOS.map((x) => [x.tipo, x.icono])) as Record<TipoCuenta, string>),
  san: 'users-three',
  por_cobrar: 'hand-coins',
};

// ------------------------------------------------------------------ grupos

export type ClaveGrupo = 'disponible' | 'deudas' | 'ahorro' | 'te_deben' | 'bienes';

export const GRUPOS: readonly {
  clave: ClaveGrupo;
  titulo: string;
  tipos: readonly TipoCuenta[];
  nota: string;
}[] = [
  {
    clave: 'disponible',
    titulo: 'Disponible',
    tipos: ['efectivo', 'banco', 'ahorro'],
    nota: 'Efectivo y cuentas de banco.',
  },
  {
    clave: 'deudas',
    titulo: 'Deudas',
    tipos: ['tarjeta', 'prestamo', 'otra_deuda'],
    nota: 'Tarjetas, préstamos y otras deudas.',
  },
  {
    clave: 'ahorro',
    titulo: 'Ahorro e inversión',
    tipos: ['certificado', 'inversion', 'san'],
    nota: 'Certificados, inversiones y SAN.',
  },
  {
    clave: 'te_deben',
    titulo: 'Te deben',
    tipos: ['por_cobrar'],
    nota: 'Lo que prestaste o pagaste por otros.',
  },
  {
    clave: 'bienes',
    titulo: 'Propiedades',
    tipos: ['bien'],
    nota: 'Casa, carro, solar y otras cosas de valor.',
  },
];

export type Grupo<T> = {
  clave: ClaveGrupo;
  titulo: string;
  cuentas: T[];
  total: TextoMonto;
  faltaTasa: boolean;
};

/** Agrupa las cuentas y suma su valor en moneda base (las que no tienen tasa no suman). */
export function agrupar<T extends { tipo: TipoCuenta; valor_base: unknown }>(
  cuentas: readonly T[],
): Grupo<T>[] {
  return GRUPOS.map((g) => {
    const lista = cuentas.filter((c) => g.tipos.includes(c.tipo));
    const conTasa = lista.filter((c) => aTexto(c.valor_base) !== null);
    return {
      clave: g.clave,
      titulo: g.titulo,
      cuentas: lista,
      total: sumar(conTasa.map((c) => monto(c.valor_base))),
      faltaTasa: conTasa.length < lista.length,
    };
  }).filter((g) => g.cuentas.length > 0);
}

/** La tarjeta principal y sus lados en otras monedas; [] si no es una tarjeta con lados. */
export function ladosDeTarjeta<
  T extends { id: string; tarjeta_id?: string | null; archivada_en: string | null },
>(cuentas: readonly T[], id: string): T[] {
  const c = cuentas.find((x) => x.id === id);
  if (!c) return [];
  const principal = (c.tarjeta_id && cuentas.find((x) => x.id === c.tarjeta_id)) || c;
  const lados = cuentas.filter((x) => x.tarjeta_id === principal.id && !x.archivada_en);
  return lados.length ? [principal, ...lados] : [];
}

/** Cada tarjeta una sola vez: los lados en otra moneda van con su principal. */
export function juntarTarjetas<T extends { id: string; tarjeta_id?: string | null }>(
  cuentas: readonly T[],
): { cuenta: T; lados: T[] }[] {
  const ids = new Set(cuentas.map((c) => c.id));
  return cuentas
    .filter((c) => !c.tarjeta_id || !ids.has(c.tarjeta_id))
    .map((cuenta) => ({ cuenta, lados: cuentas.filter((c) => c.tarjeta_id === cuenta.id) }));
}

/** Patrimonio neto: lo que tienes menos lo que debes. */
export function patrimonioNeto(activos: unknown, pasivos: unknown): TextoMonto {
  return restar(monto(activos), monto(pasivos));
}

/** Cambio del patrimonio frente al mes anterior de la serie. */
export function variacion(
  serie: readonly { mes: string; patrimonio: unknown }[],
): { cambio: TextoMonto; desde: Fecha } | null {
  if (serie.length < 2) return null;
  const ultimo = serie[serie.length - 1]!;
  const previo = serie[serie.length - 2]!;
  return { cambio: restar(monto(ultimo.patrimonio), monto(previo.patrimonio)), desde: previo.mes };
}

// ------------------------------------------------------------------ deudas

export type CuentaDeuda = {
  id: string;
  nombre: string;
  tipo: TipoCuenta;
  moneda: string;
  saldo: unknown;
  valor_base: unknown;
  tasa_anual: unknown;
  pago_minimo_pct: unknown;
  cuota: unknown;
  redito_pct?: unknown;
  monto_original?: unknown;
  plazo_meses?: unknown;
};

/**
 * Pago mensual estimado de una deuda en su moneda. Tarjeta: los intereses del mes más la parte 36
 * de lo que se debe, o el porcentaje de la cuenta (5 % si no hay) si es mayor, con el piso de su
 * moneda. Préstamo y otras: la cuota.
 */
export function minimoEstimado(
  tipo: TipoCuenta,
  deuda: TextoMonto,
  pct: unknown,
  cuota: unknown,
  prestamo?: {
    monto_original?: unknown;
    tasa_anual?: unknown;
    plazo_meses?: unknown;
    redito_pct?: unknown;
  },
  moneda = 'DOP',
): TextoMonto {
  const d = abs(monto(deuda));
  if (tipo === 'tarjeta')
    return minimoTarjeta(
      d,
      numero(prestamo?.tasa_anual) ?? 0,
      numero(pct) ?? 5,
      pisoDelMinimo(moneda),
    );
  let q = montoONulo(cuota);
  // Un préstamo sin cuota escrita paga la cuota fija que sale de su monto, tasa y plazo.
  if (!q && prestamo) {
    const capital = montoONulo(prestamo.monto_original);
    const tasa = numero(prestamo.tasa_anual);
    const plazo = numero(prestamo.plazo_meses);
    if (capital && !esCero(capital) && tasa !== null && plazo && plazo > 0)
      q = cuotaFija(capital, tasa, plazo);
  }
  // Sin cuota acordada, lo que se paga de un préstamo informal es el rédito.
  const pctRedito = numero(prestamo?.redito_pct);
  if (!q && pctRedito) q = redito(d, pctRedito, '0').redito;
  if (!q) return '0.00';
  return comparar(q, d) > 0 ? d : q;
}

export type DeudaConPlan = DeudaPlan & {
  tipo: TipoCuenta;
  moneda: string;
  /** La puso la persona. Si no, una tarjeta usa la que suelen cobrar y lo demás va en cero. */
  tieneTasa: boolean;
  tieneMinimo: boolean;
};

/** La tasa anual de una deuda: la suya, su rédito de doce meses, o la usual si es una tarjeta. */
export function tasaDeDeuda(c: Pick<CuentaDeuda, 'tipo' | 'tasa_anual' | 'redito_pct'>): {
  tasa: number;
  propia: boolean;
} {
  const anual = numero(c.tasa_anual);
  if (anual !== null) return { tasa: anual, propia: true };
  const mensual = numero(c.redito_pct);
  if (mensual !== null) return { tasa: mensual * 12, propia: true };
  return { tasa: c.tipo === 'tarjeta' ? TASA_TARJETA_USUAL : 0, propia: false };
}

/**
 * Deudas listas para planDeSalida, en moneda base. `cambio` da la tasa de cada cuenta
 * (1 para la moneda base). Solo cuentan las que deben algo; sin tasa de cambio se omiten.
 */
export function deudasDelPlan(
  cuentas: readonly CuentaDeuda[],
  cambio: (id: string) => string | null,
): { deudas: DeudaConPlan[]; sinCambio: string[] } {
  const deudas: DeudaConPlan[] = [];
  const sinCambio: string[] = [];
  for (const c of cuentas) {
    if (!esPasivo(c.tipo)) continue;
    const saldo = monto(c.saldo);
    if (!saldo.startsWith('-') || esCero(saldo)) continue;
    const base = aTexto(c.valor_base);
    const tasa = cambio(c.id);
    if (base === null || tasa === null) {
      sinCambio.push(c.id);
      continue;
    }
    const { tasa: tasaAnual, propia } = tasaDeDeuda(c);
    const minimoMoneda = minimoEstimado(
      c.tipo,
      saldo,
      c.pago_minimo_pct,
      c.cuota,
      { ...c, tasa_anual: propia || c.tipo === 'tarjeta' ? tasaAnual : null },
      c.moneda,
    );
    deudas.push({
      id: c.id,
      nombre: c.nombre,
      tipo: c.tipo,
      moneda: c.moneda,
      saldo: abs(monto(base)),
      tasaAnual,
      minimo: multiplicar(minimoMoneda, tasa),
      tieneTasa: propia,
      tieneMinimo: !esCero(minimoMoneda),
    });
  }
  return { deudas, sinCambio };
}

/** Lo que cuesta pagar solo el mínimo de una tarjeta, con el mismo mínimo del plan de deudas. */
export function costoDePagarMinimo(
  c: Pick<CuentaDeuda, 'tipo' | 'moneda' | 'saldo' | 'tasa_anual' | 'pago_minimo_pct'>,
) {
  const { tasa } = tasaDeDeuda(c);
  // El porcentaje de la cuenta ya trae los intereses dentro: aquí va solo lo que baja la deuda.
  const capital = Math.max(CAPITAL_MINIMO_PCT, (numero(c.pago_minimo_pct) ?? 5) - tasa / 12);
  return costoDelMinimo(abs(monto(c.saldo)), tasa, capital, pisoDelMinimo(c.moneda));
}

export type Comparacion = {
  avalancha: ResultadoPlan;
  bola: ResultadoPlan;
  /** Cuánto interés ahorra la avalancha frente a la bola de nieve (0 o más). */
  ahorroAvalancha: TextoMonto;
  minimoTotal: TextoMonto;
};

export function compararEstrategias(
  deudas: readonly DeudaPlan[],
  extra: TextoMonto,
  hoy: Fecha,
): Comparacion {
  const avalancha = planDeSalida(deudas, 'avalancha', extra, hoy);
  const bola = planDeSalida(deudas, 'bola_de_nieve', extra, hoy);
  const dif = restar(bola.intereses, avalancha.intereses);
  return {
    avalancha,
    bola,
    ahorroAvalancha: dif.startsWith('-') ? '0.00' : dif,
    minimoTotal: sumar(deudas.map((d) => d.minimo)),
  };
}

/** "8 meses", "1 año", "2 años y 3 meses". */
export function textoMeses(n: number): string {
  if (n <= 0) return 'este mes';
  const a = Math.floor(n / 12);
  const m = n % 12;
  const ta = a === 1 ? '1 año' : `${a} años`;
  const tm = m === 1 ? '1 mes' : `${m} meses`;
  if (a === 0) return tm;
  if (m === 0) return ta;
  return `${ta} y ${tm}`;
}

// ------------------------------------------------------------------ cálculos por tipo

/**
 * Tabla de amortización de un préstamo, o el motivo por el que no se puede hacer.
 * Con la fecha de la primera cuota, las pagadas se cuentan por fecha. Sin ella, se estiman
 * con lo que se debe hoy (`deuda`, en positivo): nunca se da por pagada una cuota que no lo está.
 */
export function amortizacion(
  c: Pick<Cuenta, 'monto_original' | 'tasa_anual' | 'plazo_meses' | 'cuota' | 'fecha_inicio'>,
  hoy: Fecha,
  deuda?: TextoMonto | null,
): { filas: Cuota[]; pagadas: number; inicio: Fecha; estimado: boolean } | { falta: string } {
  const capital = montoONulo(c.monto_original);
  const plazo = numero(c.plazo_meses);
  const tasa = numero(c.tasa_anual);
  if (!capital || esCero(capital)) return { falta: 'el monto que te prestaron' };
  if (!plazo || plazo <= 0) return { falta: 'el plazo en meses' };
  if (tasa === null) return { falta: 'la tasa anual' };
  const cuota = montoONulo(c.cuota) ?? undefined;
  try {
    if (c.fecha_inicio && fechas.esFecha(c.fecha_inicio)) {
      const filas = tablaAmortizacion(capital, tasa, plazo, c.fecha_inicio, cuota);
      return {
        filas,
        pagadas: filas.filter((f) => f.fecha <= hoy).length,
        inicio: c.fecha_inicio,
        estimado: false,
      };
    }
    // Sin fecha: las pagadas son las cuotas que ya bajaron el saldo hasta lo que se debe hoy.
    const base = tablaAmortizacion(capital, tasa, plazo, hoy, cuota);
    let pagadas = 0;
    if (deuda && !esCero(deuda)) {
      while (pagadas < base.length && comparar(base[pagadas]!.saldo, deuda) >= 0) pagadas++;
    }
    const inicio = fechas.sumarMeses(hoy, 1 - pagadas);
    const filas = tablaAmortizacion(capital, tasa, plazo, inicio, cuota);
    return { filas, pagadas, inicio, estimado: true };
  } catch {
    return { falta: 'una cuota que cubra los intereses del mes' };
  }
}

/**
 * Rendimiento mensual de un certificado: interés del mes (con redito, a la tasa anual / 12),
 * la retención y lo que queda, y cuánto acumula hasta el vencimiento.
 */
export function rendimientoCertificado(
  capital: unknown,
  tasaAnual: unknown,
  retencionPct: unknown,
  hoy: Fecha,
  vencimiento: Fecha | null,
) {
  const cap = abs(monto(capital));
  const tasa = numero(tasaAnual);
  if (tasa === null || esCero(cap)) return null;
  const bruto = redito(cap, tasa / 12, '0').redito;
  const ret = numero(retencionPct) ?? 10;
  const retencion = deCentavos(BigInt(Math.round((Number(aCentavos(bruto)) * ret) / 100)));
  const neto = restar(bruto, retencion);
  let meses: number | null = null;
  if (vencimiento && fechas.esFecha(vencimiento) && vencimiento > hoy) {
    const h = fechas.partes(hoy);
    const v = fechas.partes(vencimiento);
    meses = Math.max(0, (v.anio - h.anio) * 12 + (v.mes - h.mes) - (v.dia < h.dia ? 1 : 0));
  }
  return {
    bruto,
    retencion,
    retencionPct: ret,
    neto,
    meses,
    totalNeto: meses === null ? null : deCentavos(aCentavos(neto) * BigInt(meses)),
    vencido: !!vencimiento && vencimiento <= hoy,
  };
}

// ------------------------------------------------------------------ formulario de cuenta

export type FormCuenta = {
  tipo: TipoCuenta;
  nombre: string;
  institucionId: string | null;
  moneda: string;
  saldo: string;
  tasaCambio: string;
  principal: boolean;
  disponible: boolean;
  limite: string;
  diaCorte: string;
  diaPago: string;
  minimoPct: string;
  tasa: string;
  montoOriginal: string;
  plazo: string;
  cuota: string;
  fechaInicio: string;
  /** Solo al crear un préstamo que ya se está pagando: de aquí sale la fecha de inicio. */
  cuotasPagadas: string;
  proximaCuota: string;
  informal: boolean;
  reditoPct: string;
  vencimiento: string;
  retencionPct: string;
  nota: string;
};

export function formVacio(tipo: TipoCuenta, moneda: string): FormCuenta {
  return {
    tipo,
    nombre: '',
    institucionId: null,
    moneda,
    saldo: '',
    tasaCambio: '',
    principal: false,
    disponible: tipo === 'efectivo' || tipo === 'banco',
    limite: '',
    diaCorte: '',
    diaPago: '',
    minimoPct: '',
    tasa: '',
    montoOriginal: '',
    plazo: '',
    cuota: '',
    fechaInicio: '',
    cuotasPagadas: '',
    proximaCuota: '',
    informal: false,
    reditoPct: '',
    vencimiento: '',
    retencionPct: '',
    nota: '',
  };
}

const txt = (x: unknown) => aTexto(x) ?? '';

/** El formulario lleno con una cuenta existente (para editarla). */
export function formDeCuenta(c: Cuenta): FormCuenta {
  return {
    tipo: c.tipo,
    nombre: c.nombre,
    institucionId: c.institucion_id,
    moneda: c.moneda,
    saldo: '',
    tasaCambio: '',
    principal: c.principal,
    disponible: c.disponible,
    limite: txt(c.limite_credito),
    diaCorte: txt(c.dia_corte),
    diaPago: txt(c.dia_pago),
    minimoPct: txt(c.pago_minimo_pct),
    tasa: txt(c.tasa_anual),
    montoOriginal: txt(c.monto_original),
    plazo: txt(c.plazo_meses),
    cuota: txt(c.cuota),
    fechaInicio: c.fecha_inicio ?? '',
    cuotasPagadas: '',
    proximaCuota: '',
    informal: c.informal,
    reditoPct: txt(c.redito_pct),
    vencimiento: c.fecha_vencimiento ?? '',
    retencionPct: txt(c.retencion_pct),
    nota: c.nota ?? '',
  };
}

/** Qué bloques de campos lleva cada tipo. */
export function camposDe(tipo: TipoCuenta) {
  return {
    institucion: ['banco', 'ahorro', 'tarjeta', 'prestamo', 'certificado', 'inversion'].includes(
      tipo,
    ),
    tarjeta: tipo === 'tarjeta',
    prestamo: tipo === 'prestamo',
    certificado: tipo === 'certificado',
    otraDeuda: tipo === 'otra_deuda',
    bien: tipo === 'bien',
    principal: ['efectivo', 'banco', 'ahorro', 'tarjeta'].includes(tipo),
  };
}

/** Porcentaje escrito ("24", "24,5", "18.75 %") → texto decimal, o null. */
export function leerPorcentaje(s: string): string | null {
  const limpio = s.replace('%', '').replace(',', '.').trim();
  if (!/^\d{1,3}(\.\d{1,4})?$/.test(limpio)) return null;
  const n = Number(limpio);
  if (n < 0 || n > 999) return null;
  return String(n);
}

export function leerEntero(s: string, min: number, max: number): number | null {
  const limpio = s.trim();
  if (!/^\d{1,4}$/.test(limpio)) return null;
  const n = Number(limpio);
  return n >= min && n <= max ? n : null;
}

/** La cuota fija que saldría con monto, tasa y plazo del formulario. */
export function cuotaSugerida(
  f: Pick<FormCuenta, 'montoOriginal' | 'tasa' | 'plazo'>,
): TextoMonto | null {
  const capital = leerEntrada(f.montoOriginal);
  const tasa = leerPorcentaje(f.tasa);
  const plazo = leerEntero(f.plazo, 1, 600);
  if (!capital || capital.startsWith('-') || esCero(capital) || tasa === null || plazo === null)
    return null;
  return cuotaFija(capital, Number(tasa), plazo);
}

/** Cuándo fue la primera cuota: la próxima, menos un mes por cada una ya pagada. */
export function inicioPrestamo(
  f: Pick<FormCuenta, 'fechaInicio' | 'cuotasPagadas' | 'proximaCuota'>,
): Fecha | null {
  const proxima = f.proximaCuota.trim();
  if (fechas.esFecha(proxima))
    return fechas.sumarMeses(proxima, -(leerEntero(f.cuotasPagadas, 0, 600) ?? 0));
  const escrita = f.fechaInicio.trim();
  return fechas.esFecha(escrita) ? escrita : null;
}

/** Lo que se debe hoy según el plan del préstamo, para quien no tiene el balance a mano. */
export function deudaSegunPlan(
  f: Pick<FormCuenta, 'montoOriginal' | 'tasa' | 'plazo' | 'cuota' | 'cuotasPagadas'>,
): TextoMonto | null {
  const capital = leerEntrada(f.montoOriginal);
  const tasa = leerPorcentaje(f.tasa);
  const plazo = leerEntero(f.plazo, 1, 600);
  const pagadas = leerEntero(f.cuotasPagadas, 0, 600);
  if (!capital || capital.startsWith('-') || esCero(capital)) return null;
  if (tasa === null || plazo === null || pagadas === null || pagadas >= plazo) return null;
  if (pagadas === 0) return capital;
  try {
    const filas = tablaAmortizacion(
      capital,
      Number(tasa),
      plazo,
      '2000-01-01',
      leerEntrada(f.cuota) ?? undefined,
    );
    return filas[pagadas - 1]?.saldo ?? null;
  } catch {
    return null;
  }
}

export type ErroresCuenta = Partial<Record<keyof FormCuenta, string>>;

export function validarCuenta(
  f: FormCuenta,
  opciones: { creando: boolean; monedaBase: string; hoy?: Fecha },
): ErroresCuenta {
  const e: ErroresCuenta = {};
  const k = camposDe(f.tipo);
  const nombre = f.nombre.trim();
  if (!nombre) e.nombre = 'Ponle un nombre a la cuenta.';
  else if (nombre.length > 60) e.nombre = 'Usa 60 letras o menos.';
  const montoOpcional = (campo: keyof FormCuenta, valor: string, texto: string, cero = false) => {
    if (valor.trim() === '') return;
    const m = leerEntrada(valor);
    if (m === null || m.startsWith('-') || (!cero && esCero(m))) e[campo] = texto;
  };
  const pctOpcional = (campo: keyof FormCuenta, valor: string, max = 999) => {
    if (valor.trim() === '') return;
    const p = leerPorcentaje(valor);
    if (p === null || Number(p) > max) e[campo] = 'Escribe un porcentaje, por ejemplo 24.';
  };
  const diaOpcional = (campo: keyof FormCuenta, valor: string) => {
    if (valor.trim() !== '' && leerEntero(valor, 1, 31) === null)
      e[campo] = 'Escribe un día del 1 al 31.';
  };
  const fechaOpcional = (campo: keyof FormCuenta, valor: string) => {
    if (valor.trim() !== '' && !fechas.esFecha(valor.trim())) e[campo] = 'Elige una fecha válida.';
  };
  if (opciones.creando) {
    if (f.tipo === 'bien') {
      if (leerEntrada(f.saldo) === null || f.saldo.trim() === '')
        e.saldo = 'Escribe cuánto vale hoy.';
      else montoOpcional('saldo', f.saldo, 'Escribe cuánto vale, sin signo.');
    } else if (f.saldo.trim() !== '') {
      const m = leerEntrada(f.saldo);
      if (m === null) e.saldo = 'Ese monto no es válido.';
      else if (esPasivo(f.tipo) && m.startsWith('-'))
        e.saldo = 'Escribe lo que debes sin signo menos.';
    }
    if (f.moneda !== opciones.monedaBase && f.tasaCambio.trim() !== '') {
      const t = leerEntrada(f.tasaCambio.replace(',', '.'), 6);
      if (t === null || t.startsWith('-') || esCero(t))
        e.tasaCambio = 'Escribe la tasa, por ejemplo 60.50.';
    }
  }
  if (k.tarjeta) {
    montoOpcional('limite', f.limite, 'Escribe el límite sin signo.', true);
    diaOpcional('diaCorte', f.diaCorte);
    diaOpcional('diaPago', f.diaPago);
    pctOpcional('minimoPct', f.minimoPct, 100);
  }
  // Un certificado paga una tasa de un dígito o dos; las deudas informales pueden pasar de 100 %.
  if (k.certificado) pctOpcional('tasa', f.tasa, 100);
  else if (k.tarjeta || k.prestamo || k.otraDeuda) pctOpcional('tasa', f.tasa);
  if (k.prestamo) {
    montoOpcional('montoOriginal', f.montoOriginal, 'Escribe el monto que te prestaron.');
    if (f.plazo.trim() !== '' && leerEntero(f.plazo, 1, 600) === null)
      e.plazo = 'Escribe el plazo en meses, por ejemplo 36.';
    fechaOpcional('fechaInicio', f.fechaInicio);
    fechaOpcional('proximaCuota', f.proximaCuota);
    const plazo = leerEntero(f.plazo, 1, 600);
    const pagadas = leerEntero(f.cuotasPagadas, 0, 600);
    if (f.cuotasPagadas.trim() !== '' && pagadas === null)
      e.cuotasPagadas = 'Escribe cuántas cuotas pagaste.';
    else if (plazo !== null && pagadas !== null && pagadas >= plazo)
      e.cuotasPagadas = `El préstamo tiene ${plazo} cuotas: ya estaría saldado.`;
    if (!e.proximaCuota && opciones.hoy && f.proximaCuota && f.proximaCuota.trim() < opciones.hoy)
      e.proximaCuota = 'La próxima no puede ser antes de hoy.';
  }
  if ((k.prestamo || k.otraDeuda) && f.informal) pctOpcional('reditoPct', f.reditoPct);
  if (k.prestamo || k.otraDeuda) montoOpcional('cuota', f.cuota, 'Escribe la cuota sin signo.');
  if (k.certificado) {
    fechaOpcional('vencimiento', f.vencimiento);
    const v = f.vencimiento.trim();
    if (
      !e.vencimiento &&
      opciones.creando &&
      opciones.hoy &&
      fechas.esFecha(v) &&
      v <= opciones.hoy
    )
      e.vencimiento = 'Esa fecha ya pasó. Escribe cuándo vence el certificado.';
    pctOpcional('retencionPct', f.retencionPct, 100);
  }
  if (f.nota.length > 500) e.nota = 'Usa 500 letras o menos.';
  return e;
}

const montoONada = (s: string) => (s.trim() === '' ? null : leerEntrada(s));
const pctONada = (s: string) => (s.trim() === '' ? null : leerPorcentaje(s));
const enteroONada = (s: string, min: number, max: number) =>
  s.trim() === '' ? null : leerEntero(s, min, max);
const fechaONada = (s: string) => (s.trim() === '' ? null : s.trim());

/** Las columnas que la persona puede editar (las del grant de update en cuentas). */
export function aCambiosCuenta(f: FormCuenta): Record<string, unknown> {
  const k = camposDe(f.tipo);
  const tasa = k.tarjeta || k.prestamo || k.certificado || k.otraDeuda ? pctONada(f.tasa) : null;
  return {
    nombre: f.nombre.trim(),
    institucion_id: k.institucion ? f.institucionId : null,
    disponible: f.disponible,
    limite_credito: k.tarjeta ? montoONada(f.limite) : null,
    dia_corte: k.tarjeta ? enteroONada(f.diaCorte, 1, 31) : null,
    dia_pago: k.tarjeta ? enteroONada(f.diaPago, 1, 31) : null,
    pago_minimo_pct: k.tarjeta ? pctONada(f.minimoPct) : null,
    tasa_anual: tasa,
    monto_original: k.prestamo ? montoONada(f.montoOriginal) : null,
    plazo_meses: k.prestamo ? enteroONada(f.plazo, 1, 600) : null,
    // Sin cuota escrita, un préstamo guarda la fija de su monto, tasa y plazo: así los avisos,
    // el plan de deudas y la salud financiera cuentan su pago mensual.
    cuota: k.prestamo
      ? (montoONada(f.cuota) ?? cuotaSugerida(f))
      : k.otraDeuda
        ? montoONada(f.cuota)
        : null,
    fecha_inicio: k.prestamo ? inicioPrestamo(f) : null,
    informal: k.prestamo || k.otraDeuda ? f.informal : false,
    redito_pct: (k.prestamo || k.otraDeuda) && f.informal ? pctONada(f.reditoPct) : null,
    fecha_vencimiento: k.certificado ? fechaONada(f.vencimiento) : null,
    retencion_pct: k.certificado ? pctONada(f.retencionPct) : null,
    nota: f.nota.trim() === '' ? null : f.nota.trim(),
  };
}

/** El cuerpo de crear_cuenta (p jsonb). Los vacíos no se mandan: el servidor pone sus valores. */
export function aCuerpoCuenta(
  f: FormCuenta,
  espacioId: string,
  monedaBase: string,
): Record<string, unknown> {
  const cambios = aCambiosCuenta(f);
  const cuerpo: Record<string, unknown> = {
    espacio_id: espacioId,
    tipo: f.tipo,
    moneda: f.moneda,
    principal: camposDe(f.tipo).principal ? f.principal : false,
  };
  for (const [clave, valor] of Object.entries(cambios)) {
    if (valor === null || valor === undefined) continue;
    cuerpo[clave] = typeof valor === 'number' ? String(valor) : valor;
  }
  const saldo =
    f.saldo.trim() !== '' ? leerEntrada(f.saldo) : f.tipo === 'prestamo' ? deudaSegunPlan(f) : null;
  if (saldo && !esCero(saldo)) cuerpo.saldo = esPasivo(f.tipo) ? abs(saldo) : saldo;
  if (f.moneda !== monedaBase && f.tasaCambio.trim() !== '') {
    const t = leerEntrada(f.tasaCambio.replace(',', '.'), 6);
    if (t) cuerpo.tasa = t;
  }
  return cuerpo;
}

// ------------------------------------------------------------------ valoraciones

export function validarValoracion(
  valor: string,
  fecha: string,
  hoy: Fecha,
): { valor?: string; fecha?: string } {
  const e: { valor?: string; fecha?: string } = {};
  const m = leerEntrada(valor);
  if (valor.trim() === '' || m === null || m.startsWith('-'))
    e.valor = 'Escribe cuánto vale, sin signo.';
  if (!fechas.esFecha(fecha.trim())) e.fecha = 'Elige una fecha válida.';
  else if (fecha.trim() > hoy) e.fecha = 'La fecha no puede ser futura.';
  return e;
}

/** El nombre de una cuenta, con su moneda cuando no es la principal y el nombre no la dice ya. */
export function nombreConMoneda(c: { nombre: string; moneda: string }, base: string): string {
  return c.moneda === base || c.nombre.toUpperCase().includes(c.moneda)
    ? c.nombre
    : `${c.nombre} (${c.moneda})`;
}

/**
 * El saldo de una cuenta al cierre de cada día, contado hacia atrás desde el de hoy. Lo que falta
 * por confirmar y lo fechado después de hoy no cuentan, igual que en el saldo.
 */
export function saldoPorDia(
  saldo: TextoMonto,
  movimientos: readonly { fecha: string; estado: string; importe: TextoMonto }[],
  hoy: string,
  dias: number,
): { fecha: string; saldo: TextoMonto }[] {
  const delDia = new Map<string, bigint>();
  let actual = aCentavos(saldo);
  for (const m of movimientos) {
    if (m.estado !== 'confirmado' || m.fecha > hoy) continue;
    delDia.set(m.fecha, (delDia.get(m.fecha) ?? 0n) + aCentavos(m.importe));
  }
  const salida: { fecha: string; saldo: TextoMonto }[] = [];
  for (let i = 0; i < dias; i++) {
    const fecha = fechas.sumarDias(hoy, -i);
    salida.unshift({ fecha, saldo: deCentavos(actual) });
    actual -= delDia.get(fecha) ?? 0n;
  }
  return salida;
}
