/**
 * Métricas de rendimiento de la cartera (§5.13 del documento maestro).
 *
 * Motor puro: recibe posiciones, devuelve números. Sin base de datos ni React,
 * para que cada fórmula lleve su test con ejemplos numéricos, como exige el
 * proyecto para toda fórmula financiera.
 *
 * Sobre el uso de `number` en este archivo: aquí NO se mueve dinero, se
 * calculan RATIOS (porcentajes y proporciones). El dinero sigue viajando como
 * string exacto desde NUMERIC hasta el borde; la conversión ocurre una sola vez
 * al entrar y su resultado nunca se persiste ni se muestra como importe. Un
 * porcentaje con error en el decimotercer decimal es irrelevante; un saldo con
 * ese error, no.
 */

export interface PosicionCartera {
  activoId: string;
  nombre: string;
  clase: string;
  /** Coste total de adquisición de la posición. */
  costoTotal: number;
  /** Valor de mercado actual. */
  valorMercado: number;
  /** Fecha de la primera compra, ISO `YYYY-MM-DD`. Sin ella no hay CAGR. */
  fechaPrimeraCompra?: string | null;
}

export interface RendimientoPosicion {
  activoId: string;
  nombre: string;
  clase: string;
  costoTotal: number;
  valorMercado: number;
  gananciaAbsoluta: number;
  /** Retorno sobre la inversión, en porcentaje. */
  roiPct: number;
  /** Tasa anual compuesta equivalente, en porcentaje. `null` si no se puede calcular. */
  cagrPct: number | null;
  /** Peso de la posición sobre el total de la cartera, en porcentaje. */
  pesoPct: number;
}

/** Años transcurridos entre dos fechas, en fracción decimal. */
export function aniosEntre(desdeIso: string, hastaIso: string): number {
  const desde = new Date(`${desdeIso}T00:00:00Z`).getTime();
  const hasta = new Date(`${hastaIso}T00:00:00Z`).getTime();
  const MS_POR_ANIO = 365.25 * 24 * 60 * 60 * 1000; // .25 absorbe los bisiestos
  return (hasta - desde) / MS_POR_ANIO;
}

/**
 * ROI = (valor − coste) / coste × 100.
 *
 * Devuelve 0 cuando el coste es 0: una posición regalada o con coste
 * desconocido no tiene un rendimiento "infinito" que mostrar, y presentar
 * Infinity en la interfaz es peor que presentar 0.
 */
export function calcularRoi(costoTotal: number, valorMercado: number): number {
  if (costoTotal <= 0) return 0;
  return ((valorMercado - costoTotal) / costoTotal) * 100;
}

/**
 * CAGR = ((valor / coste)^(1/años) − 1) × 100.
 *
 * Devuelve `null` —no 0— cuando no se puede calcular, y son casos distintos:
 * un CAGR de 0 significa "no creció"; `null` significa "no se sabe todavía".
 * Confundirlos haría que una compra de ayer se muestre como rendimiento nulo.
 *
 * Por debajo de un mes no se anualiza: extrapolar 20 días a un año produce
 * cifras absurdas (un +3% semanal se convierte en +365% anual) que el usuario
 * leería como una promesa.
 */
const ANIOS_MINIMOS_PARA_ANUALIZAR = 1 / 12;

export function calcularCagr(
  costoTotal: number,
  valorMercado: number,
  anios: number,
): number | null {
  if (costoTotal <= 0 || valorMercado < 0) return null;
  if (anios < ANIOS_MINIMOS_PARA_ANUALIZAR) return null;
  return (Math.pow(valorMercado / costoTotal, 1 / anios) - 1) * 100;
}

/**
 * Índice de Herfindahl-Hirschman normalizado, como medida de concentración.
 *
 * 0 = cartera perfectamente repartida; 100 = todo en un solo activo. Se usa
 * este índice y no "número de activos" porque diez posiciones con el 91% en una
 * de ellas están concentradas, aunque sean diez.
 */
export function calcularConcentracionPct(pesosPct: number[]): number {
  const activos = pesosPct.filter((p) => p > 0);
  if (activos.length <= 1) return activos.length === 1 ? 100 : 0;

  const hhi = activos.reduce((suma, p) => suma + (p / 100) ** 2, 0);
  const minimo = 1 / activos.length; // reparto perfectamente equitativo
  return ((hhi - minimo) / (1 - minimo)) * 100;
}

export interface ResumenCartera {
  posiciones: RendimientoPosicion[];
  costoTotal: number;
  valorMercado: number;
  gananciaAbsoluta: number;
  roiPct: number;
  /** Concentración 0–100 (Herfindahl normalizado). */
  concentracionPct: number;
  /** Peso por clase de activo, en porcentaje, de mayor a menor. */
  porClase: Array<{ clase: string; valorMercado: number; pesoPct: number }>;
}

export function analizarCartera(
  posiciones: PosicionCartera[],
  hoyIso: string,
): ResumenCartera {
  const valorTotal = posiciones.reduce((s, p) => s + p.valorMercado, 0);
  const costoTotal = posiciones.reduce((s, p) => s + p.costoTotal, 0);

  const detalladas: RendimientoPosicion[] = posiciones.map((p) => {
    const anios = p.fechaPrimeraCompra ? aniosEntre(p.fechaPrimeraCompra, hoyIso) : 0;
    return {
      activoId: p.activoId,
      nombre: p.nombre,
      clase: p.clase,
      costoTotal: p.costoTotal,
      valorMercado: p.valorMercado,
      gananciaAbsoluta: p.valorMercado - p.costoTotal,
      roiPct: calcularRoi(p.costoTotal, p.valorMercado),
      cagrPct: p.fechaPrimeraCompra
        ? calcularCagr(p.costoTotal, p.valorMercado, anios)
        : null,
      pesoPct: valorTotal > 0 ? (p.valorMercado / valorTotal) * 100 : 0,
    };
  });

  const agrupado = new Map<string, number>();
  for (const p of posiciones) {
    agrupado.set(p.clase, (agrupado.get(p.clase) ?? 0) + p.valorMercado);
  }

  const porClase = [...agrupado.entries()]
    .map(([clase, valor]) => ({
      clase,
      valorMercado: valor,
      pesoPct: valorTotal > 0 ? (valor / valorTotal) * 100 : 0,
    }))
    .sort((a, b) => b.valorMercado - a.valorMercado);

  return {
    posiciones: detalladas,
    costoTotal,
    valorMercado: valorTotal,
    gananciaAbsoluta: valorTotal - costoTotal,
    roiPct: calcularRoi(costoTotal, valorTotal),
    concentracionPct: calcularConcentracionPct(detalladas.map((p) => p.pesoPct)),
    porClase,
  };
}
