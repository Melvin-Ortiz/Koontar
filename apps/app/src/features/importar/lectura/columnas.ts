// Encontrar la fila de encabezados de una tabla de movimientos y saber qué es cada columna.
import type { Celda, MonedaEstado, Renglon } from './tipos';
import { fechaAlInicio, leerMontoImpreso, monedaDe, normal } from './valores';

export type TipoColumna =
  | 'fecha'
  | 'posteo'
  | 'referencia'
  | 'descripcion'
  | 'debito'
  | 'credito'
  | 'monto'
  | 'saldo'
  | 'tipo'
  /** La moneda de cada movimiento, cuando va en su propia columna. */
  | 'moneda'
  /** Si el banco lo aplicó o no (históricos de banca en línea). */
  | 'estatus'
  | 'otra';

export type Columna = {
  tipo: TipoColumna;
  x: number;
  fin: number;
  moneda: MonedaEstado | null;
};

export type Encabezado = {
  /** Primer renglón del encabezado y cuántos ocupa. */
  desde: number;
  alto: number;
  columnas: Columna[];
};

export const esDeMonto = (t: TipoColumna) =>
  t === 'debito' || t === 'credito' || t === 'monto' || t === 'saldo';

const NO_ES_COLUMNA =
  /fecha (de |del )?(corte|limite|vencimiento|emision|impresion|generacion|apertura|nacimiento|pago)|ultimo pago|^balance (anterior|inicial|final|al|minimo|promedio|disponible)|limite de credito|credito disponible/;

export function tipoDeEncabezado(texto: string): TipoColumna | null {
  const t = normal(texto).replace(/[*:]/g, '').trim();
  if (t === '' || t.length > 48 || NO_ES_COLUMNA.test(t)) return null;
  const deb = /\b(debitos?|cargos?|retiros?|consumos?|egresos?|salidas?|debe|debit|compras)\b/.test(
    t,
  );
  const cre = /\b(creditos?|abonos?|depositos?|ingresos?|haber|credit|pagos)\b/.test(t);
  if (/^(fechas?|fec\.?|date|dia)\b/.test(t)) {
    return /\b(posteo|entrada|asiento|proceso|efectiva|valor|registro)\b/.test(t) &&
      !/transac/.test(t)
      ? 'posteo'
      : 'fecha';
  }
  if (deb && cre) return 'monto';
  if (/\b(balance|saldo)\b/.test(t)) return 'saldo';
  if (/^(estatus|estado|status)$/.test(t)) return 'estatus';
  if (/^(?:tipo de )?moneda$/.test(t)) return 'moneda';
  if (/^(tipo|d\/c|db\/cr|naturaleza|signo)\b/.test(t)) return 'tipo';
  if (
    /^(ref|referencia|id de trans|no\.? ?(de )?(ref|doc|cheque|serial|trans|aut)|numero de (ref|doc|cheque|trans|aut)|num\.?|cheque|documento|serial|autorizacion|secuencia)/.test(
      t,
    )
  ) {
    return 'referencia';
  }
  if (/descrip|detalle|concepto|comercio|establecimiento|^transaccion$|memo\b/.test(t)) {
    return 'descripcion';
  }
  if (deb) return 'debito';
  if (cre) return 'credito';
  if (/\b(monto|importe|valor|cantidad|amount)\b/.test(t)) return 'monto';
  if (/^(rd\$|us\$|pesos|dolares|dop|usd)$/.test(t)) return 'monto';
  if (/^(entrada|posteo)$/.test(t)) return 'posteo';
  return null;
}

/** Junta celdas de hasta tres renglones que quedan una encima de otra. */
function apilar(renglones: readonly Renglon[]): Celda[] {
  const salida: Celda[] = [];
  for (const r of renglones) {
    for (const c of r.celdas) {
      const encima = salida.find((s) => s.x < c.fin && c.x < s.fin);
      if (encima) {
        encima.texto = `${encima.texto} ${c.texto}`;
        encima.x = Math.min(encima.x, c.x);
        encima.fin = Math.max(encima.fin, c.fin);
      } else salida.push({ ...c });
    }
  }
  return salida.sort((a, b) => a.x - b.x);
}

const sinDatos = (r: Renglon) =>
  r.celdas.every((c) => leerMontoImpreso(c.texto) === null && fechaAlInicio(c.texto) === null);

function clasificar(celdas: readonly Celda[]): Columna[] | null {
  const columnas = celdas.map((c): Columna => {
    // "FECHAS DE ENTRADA TRANSAC." cubre dos columnas; para leer basta con saber que son fechas.
    return {
      tipo: tipoDeEncabezado(c.texto) ?? 'otra',
      x: c.x,
      fin: c.fin,
      moneda: monedaDe(c.texto),
    };
  });
  const hay = (...t: TipoColumna[]) => columnas.some((c) => t.includes(c.tipo));
  if (!hay('fecha', 'posteo') || !hay('monto', 'debito', 'credito')) return null;
  if (columnas.filter((c) => c.tipo !== 'otra').length < 3) return null;
  if (columnas.filter((c) => c.tipo === 'otra').length > 5) return null;
  if (!hay('fecha')) columnas.find((c) => c.tipo === 'posteo')!.tipo = 'fecha';
  return columnas;
}

/** Todos los encabezados de tabla del documento, en orden (se repiten en cada página). */
export function buscarEncabezados(renglones: readonly Renglon[], em: number): Encabezado[] {
  const salida: Encabezado[] = [];
  for (let i = 0; i < renglones.length; i++) {
    let mejor: { alto: number; columnas: Columna[]; puntos: number } | null = null;
    for (let alto = 1; alto <= 3 && i + alto <= renglones.length; alto++) {
      const grupo = renglones.slice(i, i + alto);
      const ultimo = grupo.at(-1)!;
      if (!sinDatos(ultimo) || ultimo.pagina !== grupo[0]!.pagina) break;
      if (alto > 1 && ultimo.y - grupo[alto - 2]!.y > em * 2.2) break;
      const columnas = clasificar(apilar(grupo));
      if (!columnas) continue;
      const utiles = columnas.filter((c) => c.tipo !== 'otra').length;
      const puntos = utiles * 10 - alto;
      if (!mejor || puntos > mejor.puntos) mejor = { alto, columnas, puntos };
    }
    if (mejor) {
      salida.push({ desde: i, alto: mejor.alto, columnas: mejor.columnas });
      i += mejor.alto - 1;
    }
  }
  return salida;
}

/**
 * A qué columna del encabezado pertenece cada grupo de montos. Los montos van alineados a la
 * derecha y el título muchas veces centrado, así que no basta con mirar cuál queda más cerca:
 * se busca el reparto en orden con la menor distancia total.
 */
export function repartirMontos(
  lugares: readonly { x: number; fin: number }[],
  columnas: readonly Columna[],
): (Columna | null)[] {
  const n = lugares.length;
  const m = columnas.length;
  if (n === 0 || m === 0) return lugares.map(() => null);
  const d = (l: { x: number; fin: number }, c: Columna) =>
    Math.abs((l.x + l.fin) / 2 - (c.x + c.fin) / 2) +
    (l.x < c.fin && c.x < l.fin ? 0 : Math.min(Math.abs(l.x - c.fin), Math.abs(c.x - l.fin)));
  if (n > m) {
    return lugares.map((l) => columnas.reduce((a, b) => (d(l, b) < d(l, a) ? b : a)));
  }
  // costo[i][j]: lo mínimo para acomodar los primeros i lugares en las primeras j columnas.
  const costo = Array.from({ length: n + 1 }, (_, i) =>
    Array.from({ length: m + 1 }, () => (i === 0 ? 0 : Infinity)),
  );
  const toma = Array.from({ length: n + 1 }, () => Array.from({ length: m + 1 }, () => false));
  for (let i = 1; i <= n; i++) {
    for (let j = i; j <= m; j++) {
      const usar = costo[i - 1]![j - 1]! + d(lugares[i - 1]!, columnas[j - 1]!);
      const saltar = costo[i]![j - 1]!;
      costo[i]![j] = Math.min(usar, saltar);
      toma[i]![j] = usar <= saltar;
    }
  }
  const salida: (Columna | null)[] = lugares.map(() => null);
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (toma[i]![j]) {
      salida[i - 1] = columnas[j - 1]!;
      i--;
    }
    j--;
  }
  return salida;
}
