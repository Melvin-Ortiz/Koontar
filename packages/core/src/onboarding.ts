/**
 * Onboarding de 4 pasos (menos de 90 segundos). La lógica vive aquí, probada; la
 * pantalla solo la dibuja.
 *   1. País, moneda y zona (detectados), con "también uso dólares".
 *   2. Cada cuánto cobras y la próxima fecha.
 *   3. Dónde tienes tu dinero hoy (efectivo, banco, tarjeta), con su saldo.
 *   4. Dos preguntas que recomiendan una vista.
 */
import { leerEntrada } from './monto';
import { esFecha, type Fecha } from './fechas';

export type Experiencia = 'nueva' | 'algo' | 'mucha';
export type Objetivo = 'controlar' | 'ahorrar' | 'deudas' | 'todo';
export type Vista = 'sencilla' | 'completa';
export type FrecuenciaCobro = 'semanal' | 'quincenal' | 'mensual' | 'irregular';

export type CuentaInicial = {
  clave: string;
  nombre: string;
  tipo: 'efectivo' | 'banco' | 'ahorro' | 'tarjeta';
  institucion_id?: string;
  moneda?: string;
  saldo: string;
  limite_credito?: string;
  dia_corte?: string;
  dia_pago?: string;
};

export type Borrador = {
  nombre: string;
  pais: string;
  moneda: string;
  zona_horaria: string;
  usa_dolares: boolean;
  tasa_usd: string;
  frecuencia_cobro: FrecuenciaCobro;
  dias_cobro: number[];
  proximo_cobro: Fecha | '';
  cuentas: CuentaInicial[];
  experiencia: Experiencia | null;
  objetivo: Objetivo | null;
  vista: Vista | null;
};

export const PASOS = ['donde', 'cobro', 'dinero', 'vista'] as const;
export type Paso = (typeof PASOS)[number];

export function borradorInicial(zona: string, pais = 'DO', moneda = 'DOP'): Borrador {
  return {
    nombre: '',
    pais,
    moneda,
    zona_horaria: zona,
    usa_dolares: false,
    tasa_usd: '',
    frecuencia_cobro: 'quincenal',
    dias_cobro: [15, 30],
    proximo_cobro: '',
    cuentas: [{ clave: 'efectivo', nombre: 'Efectivo', tipo: 'efectivo', saldo: '' }],
    experiencia: null,
    objetivo: null,
    vista: null,
  };
}

/** La vista que se recomienda según experiencia y objetivo. */
export function recomendarVista(experiencia: Experiencia | null, objetivo: Objetivo | null): Vista {
  if (experiencia === 'mucha') return 'completa';
  if (experiencia === 'algo' && objetivo === 'todo') return 'completa';
  return 'sencilla';
}

export type Errores = Partial<Record<string, string>>;

/** Qué falta en un paso para poder seguir. Vacío = se puede seguir. */
export function validarPaso(paso: Paso, b: Borrador): Errores {
  const e: Errores = {};
  if (paso === 'donde') {
    if (!b.pais) e.pais = 'Elige tu país.';
    if (b.usa_dolares && b.moneda !== 'USD') {
      const tasa = leerEntrada(b.tasa_usd, 2);
      if (!tasa || Number(tasa) <= 0) e.tasa_usd = 'Escribe a cuánto está el dólar.';
    }
  }
  if (paso === 'cobro') {
    if (b.frecuencia_cobro === 'quincenal' || b.frecuencia_cobro === 'mensual') {
      if (b.dias_cobro.length === 0) e.dias_cobro = 'Elige qué días cobras.';
      if (b.dias_cobro.some((d) => d < 1 || d > 31)) e.dias_cobro = 'Los días van del 1 al 31.';
      else if (b.dias_cobro.length === 2 && b.dias_cobro[0] === b.dias_cobro[1])
        e.dias_cobro = 'Los dos cobros deben caer en días distintos.';
    }
    if (
      (b.frecuencia_cobro === 'semanal' || b.frecuencia_cobro === 'irregular') &&
      b.proximo_cobro &&
      !esFecha(b.proximo_cobro)
    ) {
      e.proximo_cobro = 'La fecha no es válida.';
    }
    if (b.frecuencia_cobro === 'semanal' && !b.proximo_cobro)
      e.proximo_cobro = 'Elige tu próximo día de cobro.';
  }
  if (paso === 'dinero') {
    if (b.cuentas.length === 0) e.cuentas = 'Agrega al menos dónde tienes tu dinero.';
    b.cuentas.forEach((c) => {
      if (!c.nombre.trim()) e[`nombre_${c.clave}`] = 'Ponle un nombre.';
      else if (c.nombre.trim().length > 60)
        e[`nombre_${c.clave}`] = 'Usa un nombre más corto (hasta 60 letras).';
      if (c.saldo.trim() !== '' && leerEntrada(c.saldo, 2) === null)
        e[`saldo_${c.clave}`] = 'Monto no válido.';
      if (c.tipo === 'tarjeta' && c.dia_corte && !/^([1-9]|[12]\d|3[01])$/.test(c.dia_corte)) {
        e[`corte_${c.clave}`] = 'Día del 1 al 31.';
      }
    });
  }
  if (paso === 'vista') {
    if (!b.experiencia) e.experiencia = 'Elige una opción.';
    if (!b.objetivo) e.objetivo = 'Elige una opción.';
  }
  return e;
}

/** El cuerpo que recibe public.completar_onboarding. */
export function aPeticion(b: Borrador) {
  return {
    nombre: b.nombre.trim(),
    pais: b.pais,
    moneda: b.moneda,
    zona_horaria: b.zona_horaria,
    usa_dolares: b.usa_dolares,
    tasa_usd: b.usa_dolares ? (leerEntrada(b.tasa_usd, 2) ?? '') : '',
    frecuencia_cobro: b.frecuencia_cobro,
    dias_cobro:
      b.frecuencia_cobro === 'quincenal' || b.frecuencia_cobro === 'mensual' ? b.dias_cobro : [],
    proximo_cobro: b.proximo_cobro || null,
    experiencia: b.experiencia,
    objetivo: b.objetivo,
    vista: b.vista ?? recomendarVista(b.experiencia, b.objetivo),
    cuentas: b.cuentas.map((c) => ({
      nombre: c.nombre.trim(),
      tipo: c.tipo,
      institucion_id: c.institucion_id ?? null,
      moneda: c.moneda ?? b.moneda,
      saldo: c.saldo.trim() === '' ? '0' : (leerEntrada(c.saldo, 2) ?? '0'),
      limite_credito: c.limite_credito ? leerEntrada(c.limite_credito, 2) : null,
      dia_corte: c.dia_corte || null,
      dia_pago: c.dia_pago || null,
    })),
  };
}

export function progreso(paso: Paso): number {
  return (PASOS.indexOf(paso) + 1) / PASOS.length;
}
