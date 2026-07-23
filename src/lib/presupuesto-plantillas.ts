/**
 * Motor de reparto de plantillas porcentuales (50/30/20 y variantes) hacia un
 * borrador de presupuesto real -- documento maestro 5.2.2, 5.2.4, 5.2.7, 5.2.8.
 *
 * Puro: no toca Supabase. Recibe datos ya consultados (lib/queries/
 * presupuesto-plantillas.ts) y devuelve el borrador completo, para que la
 * lógica de reparto tenga fixtures de test reales sin mockear la base.
 *
 * Todo el dinero pasa por Dinero.js (money.ts) -- cero excepciones.
 */

import type { Dinero } from "dinero.js";
import { repartirMonto, restarMontos, sumarMontos, ceroMonto, dineroToNumericString } from "./money";
import { formatMoney, type CodigoMoneda } from "./format";

export type MacroCategoria = "necesidad" | "deseo" | "ahorro_deuda";

export interface CategoriaConHistorial {
  categoriaId: string;
  nombre: string;
  /** Suma de gasto real de los últimos N meses (0 = sin historial en la ventana). */
  totalGastoHistorico: Dinero<number>;
}

export interface LineaBorrador {
  categoriaId: string;
  nombre: string;
  macroCategoria: MacroCategoria;
  monto: Dinero<number>;
  tieneHistorial: boolean;
}

export interface RepartoMacroResultado {
  lineas: LineaBorrador[];
  /** > 0 solo si el macro-grupo no tiene ninguna categoría mapeada (5.2.7 punto 6). */
  excedenteSinAsignar: Dinero<number>;
  advertencia: string | null;
}

/**
 * Reparte el monto de un macro-grupo de gasto (Necesidad o Deseo) entre las
 * categorías reales del usuario mapeadas a ese grupo, proporcional a su gasto
 * histórico promedio (5.2.2). Las categorías sin historial se excluyen del
 * reparto proporcional y reciben, a partes iguales, la porción del monto que
 * les corresponde por cantidad de categorías -- nunca 0 solo por no tener
 * historial todavía.
 */
export function repartirMacroCategoria(
  montoMacro: Dinero<number>,
  moneda: CodigoMoneda,
  categorias: CategoriaConHistorial[],
  macroCategoria: MacroCategoria,
  etiquetaMacro: string,
): RepartoMacroResultado {
  if (categorias.length === 0) {
    return {
      lineas: [],
      excedenteSinAsignar: montoMacro,
      advertencia: `No tienes categorías marcadas como ${etiquetaMacro}. Configúralas en Categorías para que este presupuesto te sirva.`,
    };
  }

  const conHistorial = categorias.filter((c) => c.totalGastoHistorico.toJSON().amount > 0);
  const sinHistorial = categorias.filter((c) => c.totalGastoHistorico.toJSON().amount === 0);

  // Separar, proporcional a la CANTIDAD de categorías en cada grupo, la
  // porción que le toca a "sin historial" de la que le toca a "con historial"
  // -- repartirMonto() garantiza que ambas porciones sumen exacto montoMacro.
  const [montoSinHistorialPool, montoConHistorialPool] = repartirMonto(montoMacro, [
    sinHistorial.length,
    conHistorial.length,
  ]);

  const lineas: LineaBorrador[] = [];

  if (conHistorial.length > 0) {
    // Orden descendente por gasto histórico: si sobra 1 centavo de redondeo,
    // repartirMonto() se lo da al ratio más alto -- la categoría de mayor
    // promedio histórico, tal como pide la especificación.
    const ordenadas = [...conHistorial].sort(
      (a, b) => b.totalGastoHistorico.toJSON().amount - a.totalGastoHistorico.toJSON().amount,
    );
    const montos = repartirMonto(
      montoConHistorialPool,
      ordenadas.map((c) => c.totalGastoHistorico.toJSON().amount),
    );
    ordenadas.forEach((c, i) => {
      lineas.push({
        categoriaId: c.categoriaId,
        nombre: c.nombre,
        macroCategoria,
        monto: montos[i],
        tieneHistorial: true,
      });
    });
  }

  if (sinHistorial.length > 0) {
    const montos = repartirMonto(
      montoSinHistorialPool,
      sinHistorial.map(() => 1),
    );
    sinHistorial.forEach((c, i) => {
      lineas.push({
        categoriaId: c.categoriaId,
        nombre: c.nombre,
        macroCategoria,
        monto: montos[i],
        tieneHistorial: false,
      });
    });
  }

  return { lineas, excedenteSinAsignar: ceroMonto(moneda), advertencia: null };
}

export interface MetaFondeable {
  metaId: string;
  nombre: string;
  /** 1 = más prioritaria (se fondea primero). */
  prioridad: number;
  /** objetivo - acumulado, nunca negativo. */
  faltante: Dinero<number>;
  /** aporte_mensual_sugerido de la meta; null = intentar completarla de una vez. */
  cuotaSugerida: Dinero<number> | null;
}

export interface FondeoMeta {
  metaId: string;
  nombre: string;
  monto: Dinero<number>;
}

export interface FondeoResultado {
  fondeos: FondeoMeta[];
  /** Dinero del macro-grupo Ahorro/Deuda que no alcanzó a fondear ninguna meta (o sobró). */
  excedenteSinAsignar: Dinero<number>;
}

/** a.amount <= b.amount (misma moneda garantizada por el llamador). */
function menorOIgual(a: Dinero<number>, b: Dinero<number>): boolean {
  return a.toJSON().amount <= b.toJSON().amount;
}

/**
 * Fondea las metas activas en orden de prioridad hasta agotar
 * `montoDisponible` (5.2.4 Presupuesto por Objetivos + 5.6.5 Fondeo y
 * prioridad). Cada meta recibe como máximo lo que le falta para completarse
 * -- nunca se sobre-fondea una meta ya alcanzada. Lo que no alcanza a
 * asignarse (o si no hay metas activas) queda como excedente sin asignar,
 * nunca se pierde en silencio ni se auto-asigna a nada.
 */
export function fondearMetasPorPrioridad(
  montoDisponible: Dinero<number>,
  moneda: CodigoMoneda,
  metas: MetaFondeable[],
): FondeoResultado {
  const ordenadas = [...metas].sort((a, b) => a.prioridad - b.prioridad);
  let restante = montoDisponible;
  const fondeos: FondeoMeta[] = [];

  for (const meta of ordenadas) {
    if (restante.toJSON().amount <= 0) {
      fondeos.push({ metaId: meta.metaId, nombre: meta.nombre, monto: ceroMonto(moneda) });
      continue;
    }

    const cuotaDeseada = meta.cuotaSugerida ?? meta.faltante;
    const cuotaTope = menorOIgual(cuotaDeseada, meta.faltante) ? cuotaDeseada : meta.faltante;
    const asignado = menorOIgual(cuotaTope, restante) ? cuotaTope : restante;

    fondeos.push({ metaId: meta.metaId, nombre: meta.nombre, monto: asignado });
    restante = restarMontos(restante, asignado);
  }

  return { fondeos, excedenteSinAsignar: restante };
}

/** Porcentajes de una plantilla porcentual (deben sumar 100, se valida antes de llamar). */
export interface PorcentajesPlantilla {
  necesidad: number;
  deseo: number;
  ahorro_deuda: number;
}

export interface BorradorPresupuesto {
  /** Líneas de gasto por categoría (Necesidad + Deseo). */
  lineas: LineaBorrador[];
  /** Fondeo por meta (Ahorro/Deuda). */
  fondeos: FondeoMeta[];
  montoNecesidad: Dinero<number>;
  montoDeseo: Dinero<number>;
  montoAhorroDeuda: Dinero<number>;
  /** Dinero que no quedó asignado a ninguna línea ni meta -- nunca se pierde en silencio. */
  excedenteSinAsignar: Dinero<number>;
  advertencias: string[];
}

/**
 * Genera el borrador completo: reparte el ingreso del periodo entre los tres
 * macro-grupos de la plantilla, reparte Necesidad/Deseo por categoría
 * (5.2.7 + 5.2.2) y fondea las metas activas por prioridad con Ahorro/Deuda
 * (5.2.4 + 5.6.5). Es solo cálculo -- nunca se persiste desde aquí (5.2.8:
 * "el sistema informa, el usuario decide" exige previsualización editable
 * antes de guardar).
 */
export function generarBorrador(
  ingresoPeriodo: Dinero<number>,
  moneda: CodigoMoneda,
  porcentajes: PorcentajesPlantilla,
  categoriasNecesidad: CategoriaConHistorial[],
  categoriasDeseo: CategoriaConHistorial[],
  metas: MetaFondeable[],
): BorradorPresupuesto {
  const [montoNecesidad, montoDeseo, montoAhorroDeuda] = repartirMonto(ingresoPeriodo, [
    porcentajes.necesidad,
    porcentajes.deseo,
    porcentajes.ahorro_deuda,
  ]);

  const repartoNecesidad = repartirMacroCategoria(
    montoNecesidad,
    moneda,
    categoriasNecesidad,
    "necesidad",
    "Necesidad",
  );
  const repartoDeseo = repartirMacroCategoria(montoDeseo, moneda, categoriasDeseo, "deseo", "Deseo");
  const fondeo = fondearMetasPorPrioridad(montoAhorroDeuda, moneda, metas);

  const advertencias: string[] = [];
  if (repartoNecesidad.advertencia) advertencias.push(repartoNecesidad.advertencia);
  if (repartoDeseo.advertencia) advertencias.push(repartoDeseo.advertencia);
  if (fondeo.excedenteSinAsignar.toJSON().amount > 0) {
    const montoStr = formatMoney(dineroToNumericString(fondeo.excedenteSinAsignar), moneda, { decimales: false });
    advertencias.push(
      `Te sobran ${montoStr} de tu ${porcentajes.ahorro_deuda}% de ahorro/deuda. Créate una meta o el fondo de emergencia para no dejarlo sin destino.`,
    );
  }

  const excedenteSinAsignar = sumarMontos([
    repartoNecesidad.excedenteSinAsignar,
    repartoDeseo.excedenteSinAsignar,
    fondeo.excedenteSinAsignar,
  ]);

  return {
    lineas: [...repartoNecesidad.lineas, ...repartoDeseo.lineas],
    fondeos: fondeo.fondeos,
    montoNecesidad,
    montoDeseo,
    montoAhorroDeuda,
    excedenteSinAsignar,
    advertencias,
  };
}
