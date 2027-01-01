// Lógica pura del área Movimientos: cómo se resume una fila (monto, signo, cuentas), cómo
// se agrupa por día, los rangos de fecha de los filtros y la validación de un pago
// programado. Sin interfaz ni red; probada en logica.test.ts. Nunca suma dinero con number.
import {
  aCentavos,
  deCentavos,
  fechas,
  leerEntrada,
  type Fecha,
  type TextoMonto,
} from '@koontar/core';

import type { FiltrosMovimientos } from '@/lib/datos';
import type { MovimientoFila, Recurrente, TipoMovimiento } from '@/lib/tipos';

export const NOMBRE_TIPO: Record<TipoMovimiento, string> = {
  gasto: 'Gasto',
  ingreso: 'Ingreso',
  transferencia: 'Transferencia',
  pago_deuda: 'Pago de deuda',
  ajuste: 'Ajuste de saldo',
  apertura: 'Saldo inicial',
};

/** Dinero de una compra que volvió: entra a la cuenta y baja lo gastado en su categoría. */
export const esDevolucion = (m: Pick<MovimientoFila, 'tipo' | 'categorias'>) =>
  m.tipo === 'ingreso' && m.categorias.some((c) => c.importe_base.startsWith('-'));

export type Resumen = {
  /** Monto sin signo, en la moneda de la cuenta de origen. */
  monto: TextoMonto;
  /** Cómo se dibuja: entra (verde con +), sale (con −) o se mueve entre cuentas. */
  sentido: 'entrada' | 'salida' | 'neutro';
  origen: string | null;
  destino: string | null;
  /** Lo que llegó a la cuenta destino (otra moneda o descontado el interés). */
  montoDestino: TextoMonto | null;
};

function abs(m: TextoMonto): TextoMonto {
  const c = aCentavos(m);
  return deCentavos(c < 0n ? -c : c);
}

/** Resume un movimiento a partir de sus partidas (el servidor las ordena de menor a mayor). */
export function resumir(m: Pick<MovimientoFila, 'tipo' | 'partidas'>): Resumen {
  const ps = [...m.partidas].sort((a, b) => {
    const x = aCentavos(a.importe);
    const y = aCentavos(b.importe);
    return x < y ? -1 : x > y ? 1 : 0;
  });
  const primera = ps[0];
  if (!primera)
    return { monto: '0.00', sentido: 'neutro', origen: null, destino: null, montoDestino: null };
  if (m.tipo === 'transferencia' || m.tipo === 'pago_deuda') {
    const origen = ps.find((p) => aCentavos(p.importe) < 0n) ?? primera;
    const destino = ps.find((p) => p !== origen) ?? null;
    return {
      monto: abs(origen.importe),
      sentido: 'neutro',
      origen: origen.cuenta_id,
      destino: destino?.cuenta_id ?? null,
      montoDestino: destino ? abs(destino.importe) : null,
    };
  }
  const negativo = aCentavos(primera.importe) < 0n;
  return {
    monto: abs(primera.importe),
    sentido:
      m.tipo === 'gasto'
        ? 'salida'
        : m.tipo === 'ingreso'
          ? 'entrada'
          : negativo
            ? 'salida'
            : 'entrada',
    origen: primera.cuenta_id,
    destino: null,
    montoDestino: null,
  };
}

/** Monto con signo de un movimiento en una cuenta (para comparar con un estado de cuenta). */
export function montoEnCuenta(
  m: Pick<MovimientoFila, 'partidas'>,
  cuentaId: string,
): TextoMonto | null {
  const p = m.partidas.find((x) => x.cuenta_id === cuentaId);
  return p ? deCentavos(aCentavos(p.importe)) : null;
}

export type Dia<T> = { fecha: Fecha; filas: T[] };

/** Agrupa filas ya ordenadas por fecha en días, sin reordenar. */
export function agruparPorDia<T extends { fecha: Fecha }>(filas: readonly T[]): Dia<T>[] {
  const dias: Dia<T>[] = [];
  for (const f of filas) {
    const ultimo = dias[dias.length - 1];
    if (ultimo && ultimo.fecha === f.fecha) ultimo.filas.push(f);
    else dias.push({ fecha: f.fecha, filas: [f] });
  }
  return dias;
}

export type Rango = 'todo' | 'mes' | 'mes_pasado' | '30' | 'anio' | 'otro';

export const RANGOS: { valor: Rango; etiqueta: string }[] = [
  { valor: 'todo', etiqueta: 'Todas las fechas' },
  { valor: 'mes', etiqueta: 'Este mes' },
  { valor: 'mes_pasado', etiqueta: 'Mes pasado' },
  { valor: '30', etiqueta: 'Últimos 30 días' },
  { valor: 'anio', etiqueta: 'Este año' },
  { valor: 'otro', etiqueta: 'Otras fechas' },
];

/** Desde y hasta de un rango de los filtros. `otro` no tiene fechas propias. */
export function fechasDeRango(r: Rango, hoy: Fecha): { desde?: Fecha; hasta?: Fecha } {
  switch (r) {
    case 'mes':
      return { desde: fechas.inicioDeMes(hoy), hasta: fechas.finDeMes(hoy) };
    case 'mes_pasado': {
      const antes = fechas.sumarMeses(fechas.inicioDeMes(hoy), -1);
      return { desde: antes, hasta: fechas.finDeMes(antes) };
    }
    case '30':
      return { desde: fechas.sumarDias(hoy, -29), hasta: hoy };
    case 'anio':
      return { desde: `${hoy.slice(0, 4)}-01-01`, hasta: `${hoy.slice(0, 4)}-12-31` };
    default:
      return {};
  }
}

export type EstadoFiltros = {
  tipos: string[];
  cuenta: string | null;
  categoria: string | null;
  etiqueta: string | null;
  rango: Rango;
  desde: string;
  hasta: string;
};

export const FILTROS_VACIOS: EstadoFiltros = {
  tipos: [],
  cuenta: null,
  categoria: null,
  etiqueta: null,
  rango: 'todo',
  desde: '',
  hasta: '',
};

/** Cuántos filtros hay puestos (sin contar el texto de búsqueda). */
export function contarFiltros(f: EstadoFiltros): number {
  return (
    (f.tipos.length > 0 ? 1 : 0) +
    (f.cuenta ? 1 : 0) +
    (f.categoria ? 1 : 0) +
    (f.etiqueta ? 1 : 0) +
    (f.rango !== 'todo' ? 1 : 0)
  );
}

/** Del estado de la pantalla a lo que recibe buscar_movimientos. Fechas mal escritas se ignoran. */
export function aFiltros(
  f: EstadoFiltros,
  texto: string,
  hoy: Fecha,
  vista: 'todos' | 'por_confirmar' | 'papelera',
): FiltrosMovimientos {
  const r =
    f.rango === 'otro'
      ? {
          desde: fechas.esFecha(f.desde) ? f.desde : undefined,
          hasta: fechas.esFecha(f.hasta) ? f.hasta : undefined,
        }
      : fechasDeRango(f.rango, hoy);
  const salida: FiltrosMovimientos = {};
  if (texto.trim()) salida.texto = texto.trim();
  if (f.tipos.length > 0) salida.tipos = [...f.tipos].sort();
  if (f.cuenta) salida.cuenta_id = f.cuenta;
  if (f.categoria) salida.categoria_id = f.categoria;
  if (f.etiqueta) salida.etiqueta_id = f.etiqueta;
  if (r.desde) salida.desde = r.desde;
  if (r.hasta) salida.hasta = r.hasta;
  if (vista === 'por_confirmar') salida.por_confirmar = true;
  if (vista === 'papelera') salida.papelera = true;
  return salida;
}

// ------------------------------------------------------------------ pagos programados

export type FormRecurrente = {
  tipo: Recurrente['tipo'];
  descripcion: string;
  monto: string;
  cuentaId: string | null;
  destinoId: string | null;
  categoriaId: string | null;
  frecuencia: Recurrente['frecuencia'];
  proxima: string;
  hasta: string;
};

export type ErroresRecurrente = Partial<
  Record<'descripcion' | 'monto' | 'cuenta' | 'destino' | 'proxima' | 'hasta', string>
>;

export function validarRecurrente(f: FormRecurrente): ErroresRecurrente {
  const e: ErroresRecurrente = {};
  const d = f.descripcion.trim();
  if (d.length === 0) e.descripcion = 'Ponle un nombre, por ejemplo "Luz" o "Alquiler".';
  else if (d.length > 80) e.descripcion = 'Usa 80 letras o menos.';
  const m = leerEntrada(f.monto);
  if (!m || aCentavos(m) <= 0n) e.monto = 'Escribe un monto mayor que cero.';
  if (!f.cuentaId)
    e.cuenta = f.tipo === 'ingreso' ? 'Elige a qué cuenta entra.' : 'Elige de qué cuenta sale.';
  if (f.tipo === 'transferencia' || f.tipo === 'pago_deuda') {
    if (!f.destinoId)
      e.destino = f.tipo === 'pago_deuda' ? 'Elige qué deuda pagas.' : 'Elige a qué cuenta va.';
    else if (f.destinoId === f.cuentaId) e.destino = 'El destino no puede ser la misma cuenta.';
  }
  if (!fechas.esFecha(f.proxima)) e.proxima = 'Escribe la fecha como AAAA-MM-DD.';
  if (f.hasta.trim()) {
    if (!fechas.esFecha(f.hasta.trim())) e.hasta = 'Escribe la fecha como AAAA-MM-DD.';
    else if (fechas.esFecha(f.proxima) && f.hasta.trim() < f.proxima)
      e.hasta = 'Debe ser igual o después de la próxima fecha.';
  }
  return e;
}

/** La fecha real del primer pago: lo quincenal cae el 15 y el 30 (el último día en febrero). */
export function proximaReal(f: Pick<FormRecurrente, 'proxima' | 'frecuencia'>): string {
  return f.frecuencia === 'quincenal' && fechas.esFecha(f.proxima)
    ? fechas.alinearQuincena(f.proxima)
    : f.proxima;
}

/** Del formulario a las columnas de la tabla recurrentes (sin espacio_id ni id). */
export function aFilaRecurrente(f: FormRecurrente) {
  const conDestino = f.tipo === 'transferencia' || f.tipo === 'pago_deuda';
  return {
    tipo: f.tipo,
    descripcion: f.descripcion.trim(),
    monto: leerEntrada(f.monto) ?? '0',
    cuenta_id: f.cuentaId,
    cuenta_destino_id: conDestino ? f.destinoId : null,
    categoria_id: conDestino ? null : f.categoriaId,
    frecuencia: f.frecuencia,
    proxima_fecha: proximaReal(f),
    hasta: f.hasta.trim() || null,
  };
}

/** Un programado terminó si está inactivo y su fecha final ya pasó su próxima fecha. */
export function terminado(r: Pick<Recurrente, 'activo' | 'hasta' | 'proxima_fecha'>): boolean {
  return !r.activo && r.hasta !== null && r.hasta < r.proxima_fecha;
}

export const NOMBRE_FRECUENCIA: Record<Recurrente['frecuencia'], string> = {
  semanal: 'Cada semana',
  quincenal: 'Cada quincena',
  mensual: 'Cada mes',
  anual: 'Cada año',
};

/** La misma frecuencia en una palabra, para las filas del teléfono. */
export const FRECUENCIA_CORTA: Record<Recurrente['frecuencia'], string> = {
  semanal: 'Semanal',
  quincenal: 'Quincenal',
  mensual: 'Mensual',
  anual: 'Anual',
};

/** Al reanudar un pago pausado, su próxima fecha salta a hoy o después (no crea los que se saltó). */
export function proximaDesde(
  proxima: Fecha,
  frecuencia: Recurrente['frecuencia'],
  hoy: Fecha,
  dia?: number | null,
): Fecha {
  let f = proxima;
  // Siempre desde la original: de mes en mes, el 31 se quedaría en 28 después de febrero.
  for (let i = 1; i < 1000 && f < hoy; i++) {
    f = fechas.sumarPeriodo(proxima, frecuencia, i);
    if (dia && (frecuencia === 'mensual' || frecuencia === 'anual')) f = fechas.diaDelMes(f, dia);
  }
  return f;
}

/** "Cuota 3 · SAN del trabajo" en dos partes: en una fila, el nombre va arriba y la cuota debajo. */
export function partirCuota(titulo: string): { titulo: string; cuota?: string } {
  const p = /^(Cuota \d+) · (.+)$/.exec(titulo);
  return p ? { titulo: p[2]!, cuota: p[1] } : { titulo };
}

/** Lo que pesa un pago programado en un mes corriente: uno semanal cae 52 veces al año. */
export function alMes(monto: TextoMonto, frecuencia: Recurrente['frecuencia']): TextoMonto {
  const c = aCentavos(monto);
  return deCentavos(
    { semanal: (c * 52n) / 12n, quincenal: c * 2n, mensual: c, anual: c / 12n }[frecuencia],
  );
}

/** Cada vez que toca un pago activo de aquí a unos días, en orden. Lo atrasado cuenta como hoy. */
export function loQueViene<
  R extends Pick<Recurrente, 'activo' | 'proxima_fecha' | 'frecuencia' | 'hasta' | 'dia'>,
>(rs: readonly R[], hoy: Fecha, dias = 30): { r: R; fecha: Fecha }[] {
  const fin = fechas.sumarDias(hoy, dias);
  const veces: { r: R; fecha: Fecha }[] = [];
  for (const r of rs) {
    if (!r.activo) continue;
    for (let i = 0; i < 12; i++) {
      let f = i === 0 ? r.proxima_fecha : fechas.sumarPeriodo(r.proxima_fecha, r.frecuencia, i);
      if (i > 0 && r.dia && (r.frecuencia === 'mensual' || r.frecuencia === 'anual'))
        f = fechas.diaDelMes(f, r.dia);
      if (f > fin || (r.hasta && f > r.hasta)) break;
      veces.push({ r, fecha: f < hoy ? hoy : f });
    }
  }
  return veces.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
}
