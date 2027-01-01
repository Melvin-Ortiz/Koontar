// Lógica pura de Registrar: del estado del formulario al cuerpo de registrar_movimiento,
// y del dígito tocado al monto escrito. Probada en logica.test.ts.
import { aCentavos, convertir, deCentavos, leerEntrada, restar, sumar } from '@koontar/core';

export type TipoRegistro = 'gasto' | 'ingreso' | 'transferencia' | 'pago_deuda';

export type Formulario = {
  tipo: TipoRegistro;
  monto: string; // como se escribe: "1250.5"
  cuentaId: string | null;
  destinoId: string | null;
  montoDestino: string;
  categoriaId: string | null;
  fecha: string;
  descripcion: string;
  nota: string;
  interes: string;
  tasa: string;
  etiquetas: string[];
  divisiones: { categoriaId: string; monto: string }[];
  /** La moneda en que se escribe el monto; null es la de la cuenta. */
  moneda: string | null;
  /** Lo que cobró el banco, si la persona lo corrigió; vacío usa la tasa del día. */
  montoCuenta: string;
  viajeId: string | null;
  /** Un ingreso que es la devolución de una compra: baja lo gastado, no sube lo que ganas. */
  devolucion: boolean;
};

/** De qué tipo es la categoría que lleva: una devolución va en la del gasto que baja. */
export const tipoCategoriaDe = (f: Pick<Formulario, 'tipo' | 'devolucion'>) =>
  f.tipo === 'ingreso' && !f.devolucion ? 'ingreso' : 'gasto';

/** Un gasto o ingreso escrito en otra moneda: lo que entra o sale de verdad de la cuenta. */
export type Cobro = {
  moneda: string;
  /** Con la tasa del día, en la moneda de la cuenta. */
  estimado: string | null;
  /** El que vale: lo escrito por la persona o el estimado. */
  monto: string | null;
};

/** null si el monto ya está en la moneda de la cuenta. */
export function cobroEnCuenta(
  f: Formulario,
  monedaCuenta: string | undefined,
  tasaDe: (m: string) => string | null,
): Cobro | null {
  if ((f.tipo !== 'gasto' && f.tipo !== 'ingreso') || !f.moneda || !monedaCuenta) return null;
  if (f.moneda === monedaCuenta) return null;
  const m = leerEntrada(f.monto);
  const de = tasaDe(f.moneda);
  const a = tasaDe(monedaCuenta);
  const estimado = m && de && a ? convertir(m, de, a) : null;
  const propio = f.montoCuenta.trim() ? leerEntrada(f.montoCuenta) : null;
  return { moneda: f.moneda, estimado, monto: f.montoCuenta.trim() ? propio : estimado };
}

/** Teclado numérico: aplica una tecla al texto del monto. Máximo 2 decimales y 12 cifras. */
export function teclear(actual: string, tecla: string): string {
  if (tecla === 'borrar') return actual.slice(0, -1);
  if (tecla === 'limpiar') return '';
  if (tecla === '.') {
    if (actual.includes('.')) return actual;
    return actual === '' ? '0.' : `${actual}.`;
  }
  if (!/^\d$/.test(tecla)) return actual;
  const [ent = '', dec] = actual.split('.');
  if (dec !== undefined && dec.length >= 2) return actual;
  if (dec === undefined && ent.length >= 12) return actual;
  if (actual === '0') return tecla;
  return actual + tecla;
}

export type Faltan = Partial<
  Record<
    'monto' | 'cuenta' | 'destino' | 'montoDestino' | 'montoCuenta' | 'division' | 'interes',
    string
  >
>;

export function validar(
  f: Formulario,
  monedaOrigen?: string,
  monedaDestino?: string,
  cobro: Cobro | null = null,
): Faltan {
  const e: Faltan = {};
  const m = leerEntrada(f.monto);
  if (!m || aCentavos(m) <= 0n) e.monto = 'Escribe un monto.';
  if (cobro && m && (!cobro.monto || aCentavos(cobro.monto) <= 0n))
    e.montoCuenta = `Escribe cuánto fue en ${monedaOrigen}.`;
  if (!f.cuentaId)
    e.cuenta = f.tipo === 'ingreso' ? 'Elige a qué cuenta entra.' : 'Elige de qué cuenta sale.';
  if ((f.tipo === 'transferencia' || f.tipo === 'pago_deuda') && !f.destinoId)
    e.destino = f.tipo === 'pago_deuda' ? 'Elige qué deuda pagas.' : 'Elige a qué cuenta va.';
  if (f.destinoId && f.destinoId === f.cuentaId)
    e.destino = 'El destino no puede ser la misma cuenta.';
  if (
    (f.tipo === 'transferencia' || f.tipo === 'pago_deuda') &&
    monedaOrigen &&
    monedaDestino &&
    monedaOrigen !== monedaDestino
  ) {
    const d = leerEntrada(f.montoDestino);
    if (!d || aCentavos(d) <= 0n) e.montoDestino = `Escribe cuánto llega en ${monedaDestino}.`;
  }
  if (f.tipo === 'pago_deuda' && f.interes.trim()) {
    const i = leerEntrada(f.interes);
    if (!i || (m && aCentavos(i) >= aCentavos(m)))
      e.interes = 'El interés debe ser menor que el pago.';
  }
  if (f.divisiones.length > 0 && m) {
    let suma = 0n;
    for (const d of f.divisiones) suma += aCentavos(leerEntrada(d.monto) ?? '0');
    if (suma !== aCentavos(m))
      e.division = `Las partes suman ${deCentavos(suma)} y el total es ${m}.`;
  }
  return e;
}

/** Cómo queda la cuenta al guardar. En una tarjeta o un préstamo, el saldo negativo es lo que debes. */
export function saldoDespues(saldo: string, monto: string, tipo: TipoRegistro): string {
  return tipo === 'ingreso' ? sumar([saldo, monto]) : restar(saldo, monto);
}

/**
 * Lo que se va a guardar, dicho de corrido, para el pie. Mientras falte algo, lo primero que dice es
 * qué falta: así siempre se sabe cuál es el siguiente paso.
 */
export function fraseRegistro(x: {
  tipo: TipoRegistro;
  devolucion: boolean;
  /** Ya escrito con su moneda; null si falta. */
  monto: string | null;
  cuenta: string | null;
  destino: string | null;
  categoria: string | null;
  dia: string;
}): { titular: string; detalle: string } {
  const { tipo, monto, cuenta, destino, categoria, dia } = x;
  const entra = tipo === 'ingreso';
  const mueve = tipo === 'transferencia' || tipo === 'pago_deuda';
  const detalle = [
    cuenta && `${entra ? 'Entra a' : 'Sale de'} ${cuenta}`,
    // Con el monto puesto, el titular ya dice a dónde va.
    mueve && destino && !monto && `${tipo === 'pago_deuda' ? 'Paga' : 'Va a'} ${destino}`,
    !mueve && categoria,
    dia,
  ]
    .filter(Boolean)
    .join(' · ');
  if (!monto) return { titular: 'Escribe el monto', detalle };
  if (mueve && !destino)
    return {
      titular: tipo === 'pago_deuda' ? 'Elige qué deuda pagas' : 'Elige a dónde va',
      detalle,
    };
  if (x.devolucion) return { titular: `Te devuelven ${monto}`, detalle };
  const titular = {
    gasto: `Gastas ${monto}`,
    ingreso: `Recibes ${monto}`,
    transferencia: `Pasas ${monto} a ${destino}`,
    pago_deuda: `Pagas ${monto} de ${destino}`,
  }[tipo];
  return { titular, detalle };
}

/** El cuerpo que recibe registrar_movimiento / editar_movimiento. */
export function aCuerpo(
  f: Formulario,
  espacioId: string,
  solicitudId: string,
  cobro: Cobro | null = null,
) {
  const escrito = leerEntrada(f.monto) ?? '0';
  const monto = cobro?.monto ?? escrito;
  const cuerpo: Record<string, unknown> = {
    espacio_id: espacioId,
    solicitud_id: solicitudId,
    tipo: f.tipo,
    fecha: f.fecha,
    cuenta_id: f.cuentaId,
    monto,
    descripcion: f.descripcion.trim() || null,
    nota: f.nota.trim() || null,
    etiquetas: f.etiquetas,
  };
  if (f.tasa.trim()) cuerpo.tasa = leerEntrada(f.tasa.replace(',', '.'), 8) ?? f.tasa.trim();
  if (f.tipo === 'gasto' || f.tipo === 'ingreso') {
    if (f.divisiones.length > 0) {
      const partes = f.divisiones.map((d) => leerEntrada(d.monto) ?? '0');
      const enCuenta = cobro ? repartir(monto, escrito, partes) : partes;
      cuerpo.divisiones = f.divisiones.map((d, i) => ({
        categoria_id: d.categoriaId,
        monto: enCuenta[i],
      }));
    } else {
      cuerpo.categoria_id = f.categoriaId;
    }
    // Siempre van, también en null: así editar puede quitarlos.
    cuerpo.moneda_original = cobro ? cobro.moneda : null;
    cuerpo.monto_original = cobro ? escrito : null;
    cuerpo.viaje_id = f.viajeId;
    cuerpo.devolucion = f.tipo === 'ingreso' && f.devolucion;
  } else {
    cuerpo.cuenta_destino_id = f.destinoId;
    if (f.montoDestino.trim()) cuerpo.monto_destino = leerEntrada(f.montoDestino);
    if (f.tipo === 'pago_deuda' && f.interes.trim()) cuerpo.interes = leerEntrada(f.interes);
  }
  return cuerpo;
}

/** Lleva las partes escritas en otra moneda a la de la cuenta; la última ajusta el redondeo. */
function repartir(total: string, escrito: string, partes: string[]): string[] {
  const salida = partes.slice(0, -1).map((p) => convertir(p, total, escrito));
  return [...salida, restar(total, sumar(salida))];
}

/**
 * El momento en que se anota: la misma hora y tipo de día suelen traer el mismo gasto (el café
 * de la mañana, la salida del sábado en la noche). `dia` es 0 para domingo.
 */
export function momentoDe(hora: number, dia: number): string {
  const franja =
    hora < 5
      ? 'noche'
      : hora < 11
        ? 'manana'
        : hora < 16
          ? 'mediodia'
          : hora < 20
            ? 'tarde'
            : 'noche';
  return `${franja}-${dia === 0 || dia === 6 ? 'finde' : 'semana'}`;
}

/** Lo usado a esta hora pesa más que lo usado a cualquier hora, sin borrar lo de siempre. */
const PESO_MOMENTO = 3;

/**
 * Ordena categorías por uso (las más usadas primero) sin perder las nuevas. `usos` cuenta por
 * categoría y por "categoría@momento".
 */
export function ordenarPorUso<T extends { id: string; orden: number }>(
  cats: T[],
  usos: Record<string, number>,
  momento?: string,
): T[] {
  const puntos = (id: string) =>
    (usos[id] ?? 0) + (momento ? PESO_MOMENTO * (usos[`${id}@${momento}`] ?? 0) : 0);
  return [...cats].sort((a, b) => puntos(b.id) - puntos(a.id) || a.orden - b.orden);
}

/** Lo que se edita de un movimiento con partes o con interés, tal como se guardó. */
export function partesGuardadas(
  m: { tipo: string; partidas: { importe: string; importe_base: string }[] },
  categorias: readonly { categoria_id: string; importe_base: string }[],
  /** En la moneda en que se escribe el monto. */
  escrito: string,
): Pick<Formulario, 'divisiones' | 'interes' | 'devolucion'> {
  const abs = (x: string) => x.replace('-', '');
  const devolucion = m.tipo === 'ingreso' && categorias.some((c) => c.importe_base.startsWith('-'));
  if ((m.tipo === 'gasto' || m.tipo === 'ingreso') && categorias.length > 1) {
    const total = sumar(categorias.map((c) => abs(c.importe_base)));
    const montos = repartir(
      escrito,
      total,
      categorias.map((c) => abs(c.importe_base)),
    );
    return {
      devolucion,
      interes: '',
      divisiones: categorias.map((c, i) => ({ categoriaId: c.categoria_id, monto: montos[i]! })),
    };
  }
  if (m.tipo === 'pago_deuda' && categorias.length > 0) {
    const p = [...m.partidas].sort((a, b) =>
      aCentavos(a.importe) < aCentavos(b.importe) ? -1 : 1,
    );
    if (p.length === 2) {
      const i = restar(abs(p[0]!.importe), abs(p[1]!.importe));
      return { devolucion, divisiones: [], interes: aCentavos(i) > 0n ? i : '' };
    }
  }
  return { devolucion, divisiones: [], interes: '' };
}
