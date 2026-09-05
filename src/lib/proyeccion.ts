import {
  numericStringToDinero,
  sumarMontos,
  restarMontos,
  dineroToNumericString,
  ceroMonto,
} from "./money";
import type { CodigoMoneda } from "./format";

/**
 * Proyección de flujo de caja (§5.12).
 *
 * La fórmula del documento maestro, literal:
 *
 *   Proyección(mes futuro) = Σ recurrentes confirmados (ingresos y gastos fijos)
 *                          + promedio móvil de variables (parám.: 3 o 6 meses)
 *                          + eventos conocidos (sinking funds que vencen,
 *                            cuotas que terminan)
 *
 * ── Qué NO hace este archivo, y por qué importa ──────────────────────────
 *
 * NO calcula cuándo toca una recurrencia. Esa aritmética vive en SQL
 * (`fn_sumar_periodo`, `fn_proximas_ocurrencias`) y la regla del proyecto
 * prohíbe reimplementarla en TypeScript: el generador nocturno corre sin que
 * nadie abra la app, así que si el calendario y el generador calcularan por su
 * cuenta acabarían discrepando en los casos raros —el 31 de enero, los años
 * bisiestos— y la proyección mostraría meses que nunca ocurren.
 *
 * Esta función recibe las ocurrencias YA agregadas por mes desde
 * `fn_proyeccion_recurrentes` y solo las combina. Es `f(datos, supuestos) →
 * serie`, la función pura que §5.12 pide dejar lista para los escenarios "qué
 * pasa si" de Fase 3.
 *
 * ── Por qué es honesta sobre lo que no sabe ──────────────────────────────
 *
 * Una proyección que promete un número exacto para dentro de seis meses miente.
 * Cada mes proyectado declara en qué se basa (`confianza`), y la serie entera
 * declara cuántos meses de historial sostienen el promedio móvil. Es el mismo
 * criterio que `calcularConfianzaScore`: el número y la fiabilidad del número
 * son dos ejes, y mezclarlos pierde los dos.
 */

export type ConfianzaProyeccion = "alta" | "media" | "baja";

/** Un hecho conocido con fecha: una cuota que termina, un sinking fund que vence. */
export interface EventoProyectado {
  mes: string; // YYYY-MM
  descripcion: string;
  /** Positivo entra, negativo sale. String NUMERIC exacto. */
  monto: string;
}

/** Lo que devuelve `fn_proyeccion_recurrentes`, ya agregado por SQL. */
export interface RecurrenteMensual {
  mes: string; // YYYY-MM
  tipo: "ingreso" | "gasto";
  total: string;
}

export interface ParametrosProyeccion {
  /** Meses a proyectar, en orden ascendente. YYYY-MM. */
  meses: string[];
  /** Saldo disponible hoy, punto de partida del acumulado. */
  saldoInicial: string;
  recurrentes: RecurrenteMensual[];
  /**
   * Promedio móvil del gasto variable: lo que se gasta y NO viene de una
   * plantilla recurrente. Si viniera incluido, se contaría dos veces.
   */
  promedioGastoVariable: string;
  /** Cuántos meses de historial sostienen ese promedio. */
  mesesHistorial: number;
  eventos?: EventoProyectado[];
  moneda?: CodigoMoneda;
}

export interface MesProyectado {
  mes: string;
  ingresosRecurrentes: string;
  gastosRecurrentes: string;
  gastoVariableEstimado: string;
  eventos: EventoProyectado[];
  ingresosTotal: string;
  gastosTotal: string;
  flujoNeto: string;
  /** Saldo acumulado al final del mes, partiendo de `saldoInicial`. */
  saldoProyectado: string;
  confianza: ConfianzaProyeccion;
}

export interface ProyeccionFlujo {
  meses: MesProyectado[];
  /**
   * Primer mes en que el saldo proyectado se pone en negativo, si lo hay.
   * Es la respuesta a la pregunta que §5.12 pone como ejemplo: "en noviembre tu
   * flujo será negativo si no ajustas X".
   */
  primerMesEnRojo: string | null;
  mesesHistorial: number;
  /** Confianza de la serie completa, la del mes menos fiable. */
  confianza: ConfianzaProyeccion;
}

/**
 * Horizonte por defecto de la proyección, y ventana del promedio móvil.
 *
 * Viven en el módulo PURO y no en `queries/proyeccion.ts` porque aquel es un
 * archivo `"use server"`, y ahí solo se pueden exportar funciones asíncronas:
 * cada export se publica como Server Action con su propio endpoint, y una
 * constante no puede serlo. Además es su sitio natural — son parámetros del
 * cálculo, no de la consulta.
 */
export const MESES_PROYECCION = 6;

/** §5.12 la declara parametrizable (3 o 6 meses). */
export const VENTANA_PROMEDIO = 6;

/** Umbrales de historial, parámetros y no constantes cableadas. */
export const MESES_HISTORIAL_MEDIA = 3;
export const MESES_HISTORIAL_ALTA = 6;

/**
 * Confianza de un mes proyectado.
 *
 * Baja por dos motivos independientes y se queda con el peor: poco historial
 * detrás del promedio móvil, o mucha distancia hasta el mes proyectado. Un
 * promedio de seis meses no salva una proyección a un año vista.
 */
function confianzaDelMes(
  mesesHistorial: number,
  distanciaMeses: number,
  umbralMedia: number,
  umbralAlta: number,
): ConfianzaProyeccion {
  const porHistorial: ConfianzaProyeccion =
    mesesHistorial >= umbralAlta ? "alta" : mesesHistorial >= umbralMedia ? "media" : "baja";

  // Más allá del sexto mes, ninguna proyección de finanzas personales sostiene
  // una confianza alta: a esa distancia manda lo que aún no ha pasado.
  const porDistancia: ConfianzaProyeccion =
    distanciaMeses <= 2 ? "alta" : distanciaMeses <= 6 ? "media" : "baja";

  const orden: ConfianzaProyeccion[] = ["baja", "media", "alta"];
  return orden[Math.min(orden.indexOf(porHistorial), orden.indexOf(porDistancia))];
}

export function proyectarFlujo(p: ParametrosProyeccion): ProyeccionFlujo {
  const moneda = p.moneda ?? "DOP";
  const cero = ceroMonto(moneda);
  const eventos = p.eventos ?? [];

  const sumaPorMes = (mes: string, tipo: "ingreso" | "gasto") => {
    const filas = p.recurrentes.filter((r) => r.mes === mes && r.tipo === tipo);
    return filas.length
      ? sumarMontos(filas.map((r) => numericStringToDinero(r.total, moneda)))
      : cero;
  };

  const variableD = numericStringToDinero(p.promedioGastoVariable, moneda);

  let saldoD = numericStringToDinero(p.saldoInicial, moneda);
  let primerMesEnRojo: string | null = null;
  const meses: MesProyectado[] = [];

  p.meses.forEach((mes, indice) => {
    const ingresosRecD = sumaPorMes(mes, "ingreso");
    const gastosRecD = sumaPorMes(mes, "gasto");

    const eventosDelMes = eventos.filter((e) => e.mes === mes);
    // Un evento con monto positivo entra y con monto negativo sale. Se separan
    // en vez de sumarlos al neto para que la pantalla pueda decir POR QUÉ un
    // mes se sale de la norma, que es el valor entero de la proyección.
    const eventosD = eventosDelMes.length
      ? sumarMontos(eventosDelMes.map((e) => numericStringToDinero(e.monto, moneda)))
      : cero;

    const ingresosTotalD = ingresosRecD;
    const gastosTotalD = sumarMontos([gastosRecD, variableD]);

    // flujo = ingresos − gastos + eventos
    const flujoNetoD = sumarMontos([restarMontos(ingresosTotalD, gastosTotalD), eventosD]);
    saldoD = sumarMontos([saldoD, flujoNetoD]);

    if (primerMesEnRojo === null && saldoD.toJSON().amount < 0) {
      primerMesEnRojo = mes;
    }

    meses.push({
      mes,
      ingresosRecurrentes: dineroToNumericString(ingresosRecD),
      gastosRecurrentes: dineroToNumericString(gastosRecD),
      gastoVariableEstimado: dineroToNumericString(variableD),
      eventos: eventosDelMes,
      ingresosTotal: dineroToNumericString(ingresosTotalD),
      gastosTotal: dineroToNumericString(gastosTotalD),
      flujoNeto: dineroToNumericString(flujoNetoD),
      saldoProyectado: dineroToNumericString(saldoD),
      confianza: confianzaDelMes(
        p.mesesHistorial,
        indice + 1,
        MESES_HISTORIAL_MEDIA,
        MESES_HISTORIAL_ALTA,
      ),
    });
  });

  const orden: ConfianzaProyeccion[] = ["baja", "media", "alta"];
  const confianza = meses.length
    ? meses.reduce<ConfianzaProyeccion>(
        (peor, m) => (orden.indexOf(m.confianza) < orden.indexOf(peor) ? m.confianza : peor),
        "alta",
      )
    : "baja";

  return { meses, primerMesEnRojo, mesesHistorial: p.mesesHistorial, confianza };
}

/**
 * Los próximos N meses en formato `YYYY-MM`, empezando por el siguiente.
 *
 * Empieza en el SIGUIENTE y no en el actual a propósito: el mes en curso ya
 * tiene movimientos reales y mezclarlo con una estimación daría una cifra que
 * no es ni lo gastado ni lo previsto. El mes actual se lee en /flujo, que para
 * eso está.
 */
export function mesesFuturos(hoyLocal: string, cantidad: number): string[] {
  // Recibe `YYYY-MM-DD` en la zona del espacio, no un `Date`: leer
  // `getUTCMonth()` de `new Date()` hace que el día 31 a las 20:00 en RD
  // proyecte desde el mes siguiente, saltándose uno entero.
  const [anioStr, mesStr] = hoyLocal.split("-");
  const anio = Number(anioStr);
  const mes = Number(mesStr) - 1;

  const salida: string[] = [];
  for (let i = 1; i <= cantidad; i++) {
    const d = new Date(Date.UTC(anio, mes + i, 1));
    salida.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return salida;
}
