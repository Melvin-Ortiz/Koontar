/**
 * Borde de dinero — único lugar del cliente que traduce entre el input del
 * usuario, el string NUMERIC(14,2) que entrega/recibe Postgres, y Dinero.js.
 *
 * Regla del proyecto (CLAUDE.md): el dinero nunca pasa por number/float de JS.
 * Ningún otro módulo debe hacer parseFloat/Number(...) sobre un monto que
 * luego se sume o se persista — solo format.ts (display final) puede.
 *
 * Por qué no se parsea con parseFloat(str) * 10**exponente: la multiplicación
 * de punto flotante introduce error (1250.50 * 100 puede dar
 * 125049.99999999999 en JS). Aquí el string decimal se separa en enteros y
 * fracción por texto, sin aritmética de coma flotante en el camino.
 */

import {
  dinero,
  toDecimal,
  add,
  subtract,
  allocate,
  type Dinero,
  DOP,
  USD,
  EUR,
  type DineroCurrency,
} from "dinero.js";
import type { CodigoMoneda } from "./format";

const MONEDAS: Record<string, DineroCurrency<number>> = { DOP, USD, EUR };

/** Currency object de Dinero.js para un código ISO soportado. */
export function monedaDinero(codigo: CodigoMoneda): DineroCurrency<number> {
  const m = MONEDAS[codigo];
  if (!m) {
    throw new Error(`Moneda no soportada por Dinero.js: "${codigo}"`);
  }
  return m;
}

/**
 * String decimal ("1250.50", "-320", "1250.5") → entero de unidades menores
 * (centavos), sin pasar por multiplicación de punto flotante.
 */
function decimalStringToMinorUnits(raw: string, exponent: number): number {
  const limpio = raw.trim();
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(limpio);
  if (!match) {
    throw new Error(`Monto inválido: "${raw}"`);
  }
  const [, signo, entero, fraccion = ""] = match;
  if (fraccion.length > exponent) {
    throw new Error(
      `Monto "${raw}" tiene más decimales de los que admite la moneda (máx ${exponent})`,
    );
  }
  const fraccionRellenada = fraccion.padEnd(exponent, "0");
  const digitos = `${entero}${fraccionRellenada}`.replace(/^0+(?=\d)/, "");
  const valor = Number(digitos);
  if (!Number.isSafeInteger(valor)) {
    throw new Error(`Monto "${raw}" excede el rango seguro de enteros`);
  }
  return signo === "-" ? -valor : valor;
}

/**
 * Lectura confiable: la columna es numeric(14,2) y Postgres/PostgREST ya
 * entrega un string bien formado (ej. "1250.50", "-320.00"). Estricto a
 * propósito — si esto lanza, el dato en la base está corrupto, no el input.
 */
export function numericStringToDinero(
  raw: string,
  codigo: CodigoMoneda,
): Dinero<number> {
  const moneda = monedaDinero(codigo);
  const amount = decimalStringToMinorUnits(raw, moneda.exponent);
  return dinero({ amount, currency: moneda });
}

/**
 * Borde de escritura: input crudo del usuario (puede traer separador de
 * miles, espacios, símbolo de moneda). Tolerante en el formato de entrada,
 * pero nunca en la aritmética — la conversión a centavos sigue siendo por
 * texto, no por multiplicación de floats.
 */
export function parseMontoInput(
  raw: string,
  codigo: CodigoMoneda,
): Dinero<number> {
  const moneda = monedaDinero(codigo);
  const sinSimbolo = raw
    .trim()
    .replace(/[^\d.,-]/g, "") // fuera símbolos de moneda y espacios
    .replace(/,/g, ""); // fuera separador de miles
  if (sinSimbolo === "") {
    throw new Error("Monto vacío");
  }
  const amount = decimalStringToMinorUnits(sinSimbolo, moneda.exponent);
  return dinero({ amount, currency: moneda });
}

/** Dinero → string decimal listo para bindear en el INSERT/RPC (columna NUMERIC). */
export function dineroToNumericString(d: Dinero<number>): string {
  return toDecimal(d);
}

/**
 * Suma una lista de Dinero de la MISMA moneda. Lanza si se mezclan monedas
 * (comportamiento nativo de Dinero.js `add`) — nunca sumar montos de distinta
 * moneda sin convertir explícitamente primero.
 */
export function sumarMontos(montos: Dinero<number>[]): Dinero<number> {
  if (montos.length === 0) {
    throw new Error("sumarMontos requiere al menos un monto");
  }
  return montos.reduce((acc, m) => add(acc, m));
}

/** Monto cero en una moneda — punto de partida seguro para acumular. */
export function ceroMonto(codigo: CodigoMoneda): Dinero<number> {
  return dinero({ amount: 0, currency: monedaDinero(codigo) });
}

/** a − b. Ambos deben ser de la misma moneda (Dinero.js lo exige). */
export function restarMontos(a: Dinero<number>, b: Dinero<number>): Dinero<number> {
  return subtract(a, b);
}

/**
 * Reparte un monto proporcionalmente a `ratios` sin perder centavos: la suma
 * de los montos devueltos siempre es exactamente igual al monto original
 * (Dinero.js `allocate` resuelve el remanente de redondeo repartiéndolo, un
 * centavo a la vez, empezando por el ratio más alto -- por eso alcanza para
 * "si sobra un centavo, va a la categoría de mayor promedio histórico": basta
 * ordenar los ratios de mayor a menor antes de llamar esta función).
 *
 * Todos los ratios deben ser >= 0 y al menos uno > 0 (si el monto a repartir
 * es 0 o todos los ratios son 0 no tiene sentido llamarla -- validar antes).
 */
export function repartirMonto(monto: Dinero<number>, ratios: number[]): Dinero<number>[] {
  return allocate(monto, ratios);
}

/**
 * Suma saldos de cuentas agrupando por moneda -- nunca por Number()/reduce en
 * float. Incluye bolsillos: fn_movimientos_actualizar_saldo_cuentas ya resta
 * el saldo del padre al transferir a un bolsillo, así que no hay doble conteo.
 *
 * Devuelve la moneda con más cuentas como "principal" (simplificación: este
 * producto es mono-moneda por espacio en la práctica; conversión FX real entre
 * monedas del mismo espacio queda para cuando se use tasas_cambio).
 */
export function sumarSaldosPorMoneda(
  cuentas: { saldo_actual: string; moneda: { codigo_iso: string } | null }[],
): { total: string; moneda: CodigoMoneda; monedasDistintas: number } {
  const grupos = new Map<string, { montos: string[]; count: number }>();
  for (const c of cuentas) {
    const codigo = (c.moneda?.codigo_iso as CodigoMoneda) ?? "DOP";
    const grupo = grupos.get(codigo) ?? { montos: [], count: 0 };
    grupo.montos.push(c.saldo_actual);
    grupo.count++;
    grupos.set(codigo, grupo);
  }

  if (grupos.size === 0) {
    return { total: "0.00", moneda: "DOP", monedasDistintas: 0 };
  }

  let principal = [...grupos.entries()][0];
  for (const entry of grupos) {
    if (entry[1].count > principal[1].count) principal = entry;
  }
  const [monedaPrincipal, { montos }] = principal;

  const dineros = montos.map((m) => numericStringToDinero(m, monedaPrincipal as CodigoMoneda));
  const total = dineroToNumericString(sumarMontos(dineros));

  return { total, moneda: monedaPrincipal as CodigoMoneda, monedasDistintas: grupos.size };
}

