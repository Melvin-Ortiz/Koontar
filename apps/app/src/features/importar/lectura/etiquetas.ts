// Los datos del encabezado de un estado: saldos, corte, límite, número de cuenta. Cada banco
// los pone en un lugar distinto (al lado, debajo, en columnas por moneda), así que se busca la
// etiqueta y luego el primer valor que se pueda leer cerca.
import type { Fecha } from '@koontar/core';

import type { FormatoFecha } from '../../movimientos/csv';
import type { Celda, MonedaEstado, Renglon } from './tipos';
import {
  completarFecha,
  fechaAlInicio,
  leerMontoImpreso,
  leerPeriodo,
  monedaDe,
  normal,
  separarMontoFinal,
  type MontoLeido,
} from './valores';

export const RE_SALDO_INICIAL =
  /^(?:balance|saldo) (?:inicial|anterior|al inicio|de apertura|al corte anterior|al ultimo corte|previo|del mes anterior)\b/;
export const RE_SALDO_FINAL =
  /^(?:(?:balance|saldo) (?:final|al cierre|de cierre|nuevo|al (?:dia del )?corte(?! anterior)|total al corte)|nuevo (?:balance|saldo)|(?:balance|saldo) actual)\b/;
const RE_LIMITE = /^(?:limite (?:de credito|aprobado|total|autorizado|de la tarjeta)|limite$)/;
const RE_MINIMO = /^(?:total )?(?:pago|monto|balance|cuota) minim[oa]\b/;
const RE_FECHA_LIMITE =
  /^(?:fecha (?:limite|maxima)(?: de| para)?(?: pago)?|ultima fecha de pago|pague antes del?|pagar antes del?|fecha de vencimiento|fecha de pago|vencimiento)\b/;
const RE_CORTE = /^(?:fecha (?:de |del |al )?(?:corte|cierre)|corte al|fecha de estado)\b/;
const RE_PERIODO = /^(?:periodo|rango|desde|del\b|fecha desde|movimientos del|transacciones del)/;
const RE_EMISION =
  /^(?:fecha (?:de )?(?:emision|impresion|generacion)|generado (?:el|en)|emitido el)\b/;
const RE_NUMERO =
  /^(?:(?:numero|no|num|nro)\.? ?(?:de )?(?:la )?(?:cuenta|tarjeta|producto|contrato)|cuenta|tarjeta(?: de credito)?|producto)\b/;
const RE_MONEDA = /^(?:tipo de )?moneda\b/;

const seCruzan = (a: Celda, b: Celda, holgura = 0) =>
  a.x < b.fin + holgura && b.x < a.fin + holgura;

type Lector<T> = (texto: string) => T | null;
export type Hallazgo<T> = { valor: T; moneda: MonedaEstado | null };

/** Quita la etiqueta y lo que la une al valor. Devuelve el texto original sobrante. */
function trasEtiqueta(texto: string, re: RegExp): string | null {
  const n = normal(texto);
  const g = re.exec(n);
  if (!g) return null;
  // Las etiquetas no llevan caracteres que cambien de largo al normalizar, salvo espacios.
  return texto
    .replace(/\s+/g, ' ')
    .trim()
    .slice(g[0].length)
    .replace(/^[\s:.\-–=]+/, '');
}

export class Etiquetas {
  constructor(
    private renglones: readonly Renglon[],
    private em: number,
    private formato: FormatoFecha,
  ) {}

  /** Los valores de una etiqueta, uno por moneda si el estado trae pesos y dólares. */
  buscar<T>(re: RegExp, leer: Lector<T>): Hallazgo<T>[] {
    return this.apariciones(re, leer).next().value ?? [];
  }

  /** Cada lugar del documento donde está la etiqueta con su valor, en orden. */
  private *apariciones<T>(re: RegExp, leer: Lector<T>): Generator<Hallazgo<T>[], undefined> {
    for (let i = 0; i < this.renglones.length; i++) {
      const r = this.renglones[i]!;
      for (let k = 0; k < r.celdas.length; k++) {
        const c = r.celdas[k]!;
        let base = i;
        let resto = trasEtiqueta(c.texto, re);
        if (resto === null) {
          // Etiqueta partida en dos renglones: "Balance" arriba y "anterior" debajo.
          const sig = this.renglones[i + 1];
          const abajo =
            sig && this.cerca(r, sig, 2) ? sig.celdas.find((x) => seCruzan(c, x)) : undefined;
          if (!abajo || c.texto.length > 24 || trasEtiqueta(abajo.texto, re) !== null) continue;
          resto = trasEtiqueta(`${c.texto} ${abajo.texto}`, re);
          if (resto === null) continue;
          base = i + 1;
        }
        const etiquetaMoneda = monedaDe(resto) ?? monedaDe(c.texto);
        const mismo = leer(resto);
        if (mismo !== null) {
          yield [{ valor: mismo, moneda: etiquetaMoneda }];
          continue;
        }
        const aLaDerecha = base === i ? this.derecha(r, k, leer, i) : [];
        if (aLaDerecha.length > 0) {
          yield aLaDerecha;
          continue;
        }
        const debajo = this.debajo(c, base, leer);
        if (debajo.length > 0) {
          yield debajo.map((h) => ({ ...h, moneda: h.moneda ?? etiquetaMoneda }));
        }
      }
    }
    return undefined;
  }

  private cerca(a: Renglon, b: Renglon, veces: number) {
    return a.pagina === b.pagina && b.y - a.y <= this.em * veces;
  }

  /** La moneda de un valor según el título que tiene encima ("PESOS", "US$"). */
  private monedaEncima(c: Celda, i: number): MonedaEstado | null {
    const r = this.renglones[i]!;
    for (let k = i - 1; k >= 0 && k >= i - 14; k--) {
      const arriba = this.renglones[k]!;
      if (arriba.pagina !== r.pagina) break;
      const t = arriba.celdas.find(
        (x) =>
          seCruzan(c, x, this.em * 2) &&
          /^(?:en )?(?:rd\$|us\$|pesos|dolares|dop|usd)(?: ?\(?(?:rd\$|us\$)\)?)?$/.test(
            normal(x.texto),
          ),
      );
      if (t) return monedaDe(t.texto);
    }
    return null;
  }

  private derecha<T>(r: Renglon, k: number, leer: Lector<T>, i: number): Hallazgo<T>[] {
    const salida: Hallazgo<T>[] = [];
    for (const c of r.celdas.slice(k + 1)) {
      const v = leer(c.texto);
      if (v !== null) {
        salida.push({ valor: v, moneda: monedaDe(c.texto) ?? this.monedaEncima(c, i) });
      } else if (salida.length > 0 || !fechaAlInicio(c.texto, this.formato)) {
        if (!/^(?:rd\$|us\$|dop|usd|\$|:|al|del?)$/.test(normal(c.texto))) break;
      }
    }
    return salida;
  }

  private debajo<T>(etiqueta: Celda, i: number, leer: Lector<T>): Hallazgo<T>[] {
    const salida: Hallazgo<T>[] = [];
    let anterior = this.renglones[i]!;
    for (let k = i + 1; k < this.renglones.length && k <= i + 4; k++) {
      const r = this.renglones[k]!;
      if (!this.cerca(anterior, r, 3.2)) break;
      const monedaDeFila = r.celdas[0] ? monedaDe(r.celdas[0].texto) : null;
      const c = r.celdas
        .filter((x) => seCruzan(etiqueta, x, this.em * 0.5))
        .find((x) => leer(x.texto) !== null);
      if (c) {
        salida.push({
          valor: leer(c.texto)!,
          moneda: monedaDe(c.texto) ?? monedaDeFila ?? this.monedaEncima(etiqueta, i),
        });
        if (!monedaDeFila) break;
      } else if (salida.length > 0) break;
      anterior = r;
    }
    return salida;
  }

  // ---------------------------------------------------------------- lectores

  private monto = (texto: string): MontoLeido | null => {
    const t = texto.trim();
    const directo = leerMontoImpreso(t);
    if (directo) return directo;
    // "30/09/2026 29,999.99": el saldo viene con su fecha delante.
    const f = fechaAlInicio(t.replace(/^(?:al?|del?) /i, ''), this.formato);
    if (f) return leerMontoImpreso(f.resto.replace(/^[:\s]+/, ''));
    const fin = separarMontoFinal(t);
    return fin && fin.antes.length < 14 ? leerMontoImpreso(fin.monto) : null;
  };

  private fecha = (texto: string): Fecha | null => {
    const f = fechaAlInicio(texto.replace(/^(?:al?|el) /i, ''), this.formato);
    return f && f.fecha.a !== null ? completarFecha(f.fecha, null) : null;
  };

  montos(re: RegExp): Hallazgo<MontoLeido>[] {
    return this.buscar(re, this.monto).map((h) => ({ ...h, moneda: h.valor.moneda ?? h.moneda }));
  }

  saldoInicial = () => this.montos(RE_SALDO_INICIAL);
  saldoFinal = () => this.montos(RE_SALDO_FINAL);
  /**
   * Todos los saldos con ese nombre. Un estado de tarjeta puede traer dos resúmenes con las
   * mismas palabras (el de la tarjeta y el de la línea de cuotas): cuál es cuál lo dice la suma.
   */
  todos(re: RegExp): Hallazgo<MontoLeido>[] {
    return [...this.apariciones(re, this.monto)]
      .flat()
      .map((h) => ({ ...h, moneda: h.valor.moneda ?? h.moneda }));
  }
  limite = () => this.montos(RE_LIMITE);
  pagoMinimo = () => this.montos(RE_MINIMO);
  fechaLimite = () => this.buscar(RE_FECHA_LIMITE, this.fecha)[0]?.valor ?? null;
  corte = () => this.buscar(RE_CORTE, this.fecha)[0]?.valor ?? null;
  emision = () => this.buscar(RE_EMISION, this.fecha)[0]?.valor ?? null;
  moneda = () => this.buscar(RE_MONEDA, monedaDe)[0]?.valor ?? null;

  /** El rango que cubre el estado, si lo dice. */
  periodo(): { desde: Fecha; hasta: Fecha } | null {
    for (const r of this.renglones) {
      const k = r.celdas.findIndex((c) => RE_PERIODO.test(normal(c.texto)));
      if (k < 0) continue;
      // El renglón completo desde la etiqueta: "Período, Desde:, 01/11/2026, Hasta:, 30/11/2026".
      const t = r.celdas
        .slice(k)
        .map((c) => c.texto)
        .join(' ')
        .replace(/^.*?(?=\d|\b(?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic))/i, '');
      const p = leerPeriodo(t, this.formato);
      if (p) return p;
      // Pegado con algo detrás: se prueba quitando celdas del final.
      for (let n = r.celdas.length - 1; n > k; n--) {
        const corto = leerPeriodo(
          r.celdas
            .slice(k, n)
            .map((c) => c.texto)
            .join(' ')
            .replace(/^\D*/, ''),
          this.formato,
        );
        if (corto) return corto;
      }
    }
    return null;
  }

  /**
   * Los totales que el banco pone al pie ("34 DEBITOS 12,300.00", "Cantidad créditos: 7"). Con
   * ellos se sabe si faltó algún movimiento aunque los balances encadenen.
   */
  totales(): Record<'debitos' | 'creditos', { cantidad: number | null; suma: bigint | null }> {
    const salida = {
      debitos: { cantidad: null as number | null, suma: null as bigint | null },
      creditos: { cantidad: null as number | null, suma: null as bigint | null },
    };
    for (const r of this.renglones) {
      const t = normal(r.celdas.map((c) => c.texto).join(' '));
      for (const cual of ['debitos', 'creditos'] as const) {
        const antes = new RegExp(`(?:^|\\s)(\\d{1,5}) ${cual}\\b`).exec(t);
        const despues = new RegExp(`cantidad (?:de )?${cual}:? ?(\\d{1,5})(?![\\d.,])`).exec(t);
        const g = antes ?? despues;
        if (!g) continue;
        salida[cual].cantidad = Number(g[1]);
        const monto = antes ? this.monto(r.celdas.at(-1)!.texto) : null;
        salida[cual].suma = monto?.centavos ?? null;
      }
    }
    return salida;
  }

  /** Los últimos cuatro del número de cuenta o tarjeta. Nunca se guarda el número completo. */
  ultimos4(): string | null {
    const leer = (texto: string): string | null => {
      const g = /(?:^|\s)((?:[\dxX*•]+[- ]?){1,8})(?=$|\s|-)/.exec(texto.trim());
      if (!g || !/[\d*xX•]{4}/.test(g[1]!.replace(/[- ]/g, ''))) return null;
      const d = g[1]!.replace(/\D/g, '');
      return d.length >= 4 ? d.slice(-4) : null;
    };
    const directo = this.buscar(RE_NUMERO, leer)[0]?.valor;
    if (directo) return directo;
    for (const r of this.renglones) {
      for (const c of r.celdas) {
        const iban = /\bDO\d{2}[A-Z]{4}(\d{20})\b/.exec(c.texto.replace(/\s/g, ''));
        if (iban) return iban[1]!.slice(-4);
        const oculto = /(?:[*xX•]{4}[- ]?){1,3}(\d{4})\b/.exec(c.texto);
        if (oculto) return oculto[1]!;
      }
    }
    return null;
  }
}
