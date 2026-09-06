/**
 * Motor de Cálculo del Score de Salud Financiera (0 - 100 pts)
 * 
 * Evalúa 5 dimensiones ajustadas progresivamente según los meses con datos:
 * 1. Tasa de Ahorro (30 pts max) — Flujo neto vs Ingresos
 * 2. Ratio Deuda / Ingreso Mensual Promedio (25 pts max) — Compromisos vs Capacidad de pago mensual
 * 3. Fondo de Emergencia (25 pts max) — Cobertura en meses de gasto promedio
 * 4. Control de Gasto Hormiga (10 pts max) — Porcentaje de consumos impulsivos
 * 5. Disciplina Presupuestaria (10 pts max) — Ejecución del presupuesto del período
 */

import { numericStringToDinero, sumarMontos, dineroToNumericString } from "./money";
import { parseFechaLocal, type CodigoMoneda } from "./format";

/**
 * Un monto tal y como sale de una columna `NUMERIC` de Postgres: `"45000.00"`.
 *
 * ── Por qué los KPIs reciben string y no `number` ─────────────────────────
 *
 * La regla dura del proyecto es que el dinero nunca pasa por `number`. Este
 * archivo la incumplía: `KpiInputs` pedía `number`, así que cada llamador hacía
 * `Number(resumen.ingresos)` en el sitio de la llamada — el dashboard tenía
 * once de esas conversiones seguidas. El borde exacto estaba, pero se cruzaba
 * antes de llegar aquí y nadie lo veía porque la conversión ocurría en otro
 * archivo.
 *
 * Ahora el borde está DENTRO: los montos entran exactos y se convierten una
 * sola vez, en `aRatio()`. La aritmética de ratios sigue en `number` a
 * propósito (ver `aRatio`), pero ya no hay ningún punto del sistema donde un
 * monto se vuelva coma flotante sin que se vea.
 */
export type MontoExacto = string;

/**
 * Convierte un monto exacto al `number` con el que se calculan los ratios.
 *
 * ── Por qué aquí SÍ se usa `number`, y por qué es seguro ─────────────────
 *
 * Lo que sale de estas funciones no es dinero: son porcentajes, meses de
 * cobertura y una puntuación de 0 a 100. Ninguno se persiste como importe ni
 * se suma a otro importe. Dinero.js no divide de forma natural, y forzar cada
 * ratio a pasar por él daría un código artificioso sin ganar un solo centavo
 * de exactitud en el resultado.
 *
 * Lo que sí importa es que la conversión ocurra en UN sitio y que sea
 * verificada. `numericStringToDinero` parsea por texto (no por
 * `parseFloat`) y LANZA con una entrada malformada; el `Number(...)` de antes
 * devolvía `NaN` en silencio y lo propagaba por todo el score.
 */
function aRatio(monto: MontoExacto | undefined, moneda: CodigoMoneda = "DOP"): number {
  if (monto === undefined || monto === null || monto === "") return 0;
  return Number(dineroToNumericString(numericStringToDinero(monto, moneda)));
}

export interface KpiInputs {
  ingresosMes: MontoExacto;
  gastosMes: MontoExacto;
  flujoMes: MontoExacto;
  hormigaMes: MontoExacto;
  totalDeuda: MontoExacto;
  saldoTotalCuentas: MontoExacto;
  presupuestadoMes?: MontoExacto;
  gastadoPresupuestoMes?: MontoExacto;
  /** Promedio histórico de ingresos mensuales por los meses transcurridos */
  promedioIngresosMensual?: MontoExacto;
  /** Promedio histórico de gastos mensuales por los meses transcurridos */
  promedioGastosMensual?: MontoExacto;
  /** Cantidad de meses/períodos con actividad en el sistema. NO es dinero. */
  mesesConDatos?: number;
}

export interface DimensionScore {
  puntos: number;
  max: number;
  porcentaje: number;
  mensaje: string;
}

/**
 * Umbrales de confianza del score, en meses de historial.
 *
 * Parámetros con default, no números mágicos: el llamador puede sobreescribirlos
 * desde `parametros_espacio` cuando exista la pantalla de configuración de KPIs,
 * igual que `mesesObjetivo` en `calcularCoberturaFondoEmergencia`.
 *
 * Por qué 3 y 6: las dos dimensiones que dependen de promedios históricos
 * (fondo de emergencia contra gasto promedio, y deuda contra ingreso promedio)
 * usan `promedioGastosMensual` / `promedioIngresosMensual`. Con un solo mes ese
 * "promedio" es un único dato, y un mes atípico —un aguinaldo, una reparación
 * del carro— lo arrastra entero. A partir de 3 meses el promedio ya absorbe un
 * atípico; a partir de 6 cubre un semestre completo con su estacionalidad.
 */
export const MESES_CONFIANZA_MEDIA = 3;
export const MESES_CONFIANZA_ALTA = 6;

export type NivelConfianza = "baja" | "media" | "alta";

export interface ConfianzaScore {
  nivel: NivelConfianza;
  mesesConDatos: number;
  /** Texto listo para mostrar bajo el score. Nunca vacío. */
  mensaje: string;
}

export interface ScoreSalud {
  score: number; // 0 - 100
  etiqueta: "Excelente" | "Bueno" | "Regular" | "Crítico";
  mensaje: string;
  /**
   * score - scoreAnterior (segundo parámetro de calcularScoreSalud). 0 si no
   * se pasa `scoreAnterior` -- el caller lo obtiene del último
   * kpi_valores_snapshot cerrado (getScoreSaludUltimoCierre); esta función
   * sigue siendo pura, nunca lee la BD por su cuenta.
   */
  deltaVsMesAnterior: number;
  /**
   * Cuánto historial sostiene este score. NO altera `score` — ver la nota de
   * decisión en `calcularConfianzaScore`.
   */
  confianza: ConfianzaScore;
  dimensiones: {
    ahorro: DimensionScore;
    deuda: DimensionScore;
    emergencia: DimensionScore;
    hormiga: DimensionScore;
    presupuesto: DimensionScore;
  };
}

/**
 * KPI DTI — Debt-to-Income / Carga de deuda (§5.11 KPI #5):
 * DTI = Σ cuotas mensuales ÷ ingreso mensual
 * Umbrales spec: verde <30%, amarillo 30-40%, rojo >40%
 */
export function calcularDTI(
  cuotasMensualesExactas: MontoExacto,
  ingresoMensualExacto: MontoExacto,
): { dtiPct: number; semaforo: "verde" | "amarillo" | "rojo" } {
  const cuotasMensuales = aRatio(cuotasMensualesExactas);
  const ingresoMensual = aRatio(ingresoMensualExacto);
  if (ingresoMensual <= 0) return { dtiPct: cuotasMensuales > 0 ? 100 : 0, semaforo: "rojo" };
  const dtiPct = Math.round((cuotasMensuales / ingresoMensual) * 10000) / 100;
  const semaforo = dtiPct < 30 ? "verde" : dtiPct <= 40 ? "amarillo" : "rojo";
  return { dtiPct, semaforo };
}

/**
 * KPI Cobertura del Fondo de Emergencia (§5.11 KPI #3):
 * Cobertura = Fondo disponible ÷ Gasto mensual base
 * Umbrales spec: verde >= 6 meses (o mesesObjetivo), amarillo 1-3 meses, rojo < 1 mes
 */
export function calcularCoberturaFondoEmergencia(
  fondoDisponibleExacto: MontoExacto,
  gastoMensualBaseExacto: MontoExacto,
  mesesObjetivo: number = 6
): { mesesCobertura: number; semaforo: "verde" | "amarillo" | "rojo" } {
  const fondoDisponible = aRatio(fondoDisponibleExacto);
  const gastoMensualBase = aRatio(gastoMensualBaseExacto);
  if (gastoMensualBase <= 0) return { mesesCobertura: 99, semaforo: "verde" };
  const mesesCobertura = Math.round((fondoDisponible / gastoMensualBase) * 10) / 10;
  const semaforo = mesesCobertura >= mesesObjetivo ? "verde" : mesesCobertura >= 1 ? "amarillo" : "rojo";
  return { mesesCobertura, semaforo };
}

/**
 * KPI Tasa de Ahorro (§5.11 KPI #2):
 * Tasa = (Ingresos − Gastos) ÷ Ingresos
 * Umbrales spec: verde > 20%, amarillo 10-20%, rojo < 10%
 */
export function calcularTasaAhorro(
  ingresosExactos: MontoExacto,
  gastosExactos: MontoExacto,
): { tasaPct: number; semaforo: "verde" | "amarillo" | "rojo" } {
  const ingresos = aRatio(ingresosExactos);
  const gastos = aRatio(gastosExactos);
  if (ingresos <= 0) return { tasaPct: 0, semaforo: "rojo" };
  const tasaPct = Math.round(((ingresos - gastos) / ingresos) * 10000) / 100;
  const semaforo = tasaPct > 20 ? "verde" : tasaPct >= 10 ? "amarillo" : "rojo";
  return { tasaPct, semaforo };
}

/**
 * Traduce los meses de historial a un nivel de confianza del score.
 *
 * DECISIÓN (23 ago 2026) — por qué `mesesConDatos` informa la confianza y no
 * puntúa dentro del score:
 *
 * La tentación era restar puntos cuando el historial es corto. Se descartó
 * porque rompe dos cosas que ya están construidas:
 *
 *  1. **El delta mes contra mes mentiría.** `deltaVsMesAnterior` compara el
 *     score con el del último cierre. Si el score subiera porque el usuario
 *     acumuló un mes más de historial, el dashboard anunciaría una mejora
 *     financiera que no ocurrió. El usuario no hizo nada: pasó el tiempo.
 *
 *  2. **Los snapshots dejarían de ser comparables.** El score se archiva en
 *     `kpi_valores_snapshot` al cerrar el mes, y es inmutable por diseño
 *     (§5.10.2). Una serie donde los primeros valores están penalizados por
 *     una razón ajena a las finanzas del usuario es una serie que no se puede
 *     leer como tendencia — y la serie es justo lo que dibuja `ScoreCard`.
 *
 * El score responde "¿cómo está tu salud financiera?". Los meses de historial
 * responden otra pregunta: "¿cuánto me puedo fiar de esa respuesta?". Son ejes
 * distintos y mezclarlos pierde los dos. Así que el score queda intacto —
 * ningún usuario ve su puntuación cambiar por este trabajo — y la confianza se
 * publica al lado, que además es lo honesto: hoy un espacio con un mes de vida
 * muestra un score con el mismo aplomo que uno con dos años.
 */
export function calcularConfianzaScore(
  mesesConDatos: number = 0,
  umbralMedia: number = MESES_CONFIANZA_MEDIA,
  umbralAlta: number = MESES_CONFIANZA_ALTA,
): ConfianzaScore {
  const meses = Math.max(0, Math.floor(mesesConDatos));

  if (meses >= umbralAlta) {
    return {
      nivel: "alta",
      mesesConDatos: meses,
      mensaje: `Basado en ${meses} meses de historial`,
    };
  }

  if (meses >= umbralMedia) {
    return {
      nivel: "media",
      mesesConDatos: meses,
      mensaje: `Basado en ${meses} meses — gana precisión al llegar a ${umbralAlta}`,
    };
  }

  if (meses <= 0) {
    return {
      nivel: "baja",
      mesesConDatos: 0,
      mensaje: "Sin historial todavía — el score es orientativo",
    };
  }

  return {
    nivel: "baja",
    mesesConDatos: meses,
    mensaje:
      meses === 1
        ? "Basado en 1 mes — todavía es orientativo"
        : `Basado en ${meses} meses — todavía es orientativo`,
  };
}

export function calcularScoreSalud(inputs: KpiInputs, scoreAnterior?: number): ScoreSalud {
  // El borde exacto, cruzado una sola vez. A partir de aquí el cuerpo razona
  // en `number` porque todo lo que produce son ratios y puntos, nunca importes.
  const ingresosMes = aRatio(inputs.ingresosMes);
  const gastosMes = aRatio(inputs.gastosMes);
  const flujoMes = aRatio(inputs.flujoMes);
  const hormigaMes = aRatio(inputs.hormigaMes);
  const totalDeuda = aRatio(inputs.totalDeuda);
  const saldoTotalCuentas = aRatio(inputs.saldoTotalCuentas);
  // Los opcionales conservan su `undefined`: el cuerpo distingue "no hay
  // presupuesto" de "hay un presupuesto de cero", y aplanarlos a 0 borraría esa
  // diferencia en la dimensión de disciplina presupuestaria.
  const presupuestadoMes =
    inputs.presupuestadoMes === undefined ? undefined : aRatio(inputs.presupuestadoMes);
  const gastadoPresupuestoMes =
    inputs.gastadoPresupuestoMes === undefined ? undefined : aRatio(inputs.gastadoPresupuestoMes);
  const promedioIngresosMensual =
    inputs.promedioIngresosMensual === undefined ? undefined : aRatio(inputs.promedioIngresosMensual);
  const promedioGastosMensual =
    inputs.promedioGastosMensual === undefined ? undefined : aRatio(inputs.promedioGastosMensual);
  const mesesConDatos = inputs.mesesConDatos;

  const confianza = calcularConfianzaScore(mesesConDatos);

  // Si no hay ingresos ni gastos ni cuentas (espacio recién creado), devolver estado neutral inicial
  if (ingresosMes === 0 && gastosMes === 0 && saldoTotalCuentas === 0 && totalDeuda === 0) {
    return {
      score: 50,
      etiqueta: "Regular",
      mensaje: "Comienza a registrar movimientos para evaluar tu salud financiera",
      deltaVsMesAnterior: 0,
      confianza,
      dimensiones: {
        ahorro: { puntos: 10, max: 30, porcentaje: 33, mensaje: "Sin ingresos registrados en el período" },
        deuda: { puntos: 25, max: 25, porcentaje: 100, mensaje: "Sin deudas registradas" },
        emergencia: { puntos: 5, max: 25, porcentaje: 20, mensaje: "Crea tu primer fondo de ahorro" },
        hormiga: { puntos: 10, max: 10, porcentaje: 100, mensaje: "Sin gastos hormiga" },
        presupuesto: { puntos: 5, max: 10, porcentaje: 50, mensaje: "Sin presupuesto configurado" },
      },
    };
  }

  // 1. Tasa de Ahorro (30 pts max) — Meta: 20% del ingreso
  const ingresoRef = ingresosMes > 0 ? ingresosMes : (promedioIngresosMensual || 0);
  let ptsAhorro = 0;
  let pctTasaAhorro = 0;
  if (ingresoRef > 0) {
    pctTasaAhorro = (flujoMes / ingresoRef) * 100;
    if (pctTasaAhorro >= 20) {
      ptsAhorro = 30;
    } else if (pctTasaAhorro > 0) {
      ptsAhorro = Math.round((pctTasaAhorro / 20) * 30);
    } else {
      ptsAhorro = 0; // Flujo negativo o cero
    }
  }
  const dimAhorro: DimensionScore = {
    puntos: Math.min(30, Math.max(0, ptsAhorro)),
    max: 30,
    porcentaje: Math.max(0, Math.round(pctTasaAhorro)),
    mensaje: pctTasaAhorro >= 20 ? "Excelente capacidad de ahorro" : "Intenta ahorrar al menos el 20% de tus ingresos",
  };

  // 2. Deuda / Ingreso Mensual (25 pts max)
  const gastoRef = promedioGastosMensual || gastosMes || 1;
  const mesesDeuda = totalDeuda / (ingresoRef || gastoRef);
  let ptsDeuda = 25;
  if (mesesDeuda > 6) {
    ptsDeuda = 0;
  } else if (mesesDeuda > 0) {
    ptsDeuda = Math.round((1 - mesesDeuda / 6) * 25);
  }
  const dimDeuda: DimensionScore = {
    puntos: Math.min(25, Math.max(0, ptsDeuda)),
    max: 25,
    porcentaje: Math.max(0, 100 - Math.round((mesesDeuda / 6) * 100)),
    mensaje: totalDeuda === 0 ? "Sin deudas registradas" : `Deuda equivalente a ${mesesDeuda.toFixed(1)} meses de ingreso`,
  };

  // 3. Fondo de Emergencia (25 pts max) — Cobertura vs Gasto Mensual Promedio (Meta: 3 meses)
  const mesesCobertura = saldoTotalCuentas / gastoRef;
  let ptsEmergencia = 0;
  if (mesesCobertura >= 3) {
    ptsEmergencia = 25;
  } else if (mesesCobertura > 0) {
    ptsEmergencia = Math.round((mesesCobertura / 3) * 25);
  }
  const dimEmergencia: DimensionScore = {
    puntos: Math.min(25, Math.max(0, ptsEmergencia)),
    max: 25,
    porcentaje: Math.min(100, Math.round((mesesCobertura / 3) * 100)),
    mensaje: `Fondo actual cubre ${mesesCobertura.toFixed(1)} meses de gasto`,
  };

  // 4. Control de Gasto Hormiga (10 pts max) — Meta: < 5% del gasto mensual
  const pctHormiga = gastosMes > 0 ? (hormigaMes / gastosMes) * 100 : 0;
  let ptsHormiga = 10;
  if (pctHormiga > 15) {
    ptsHormiga = 0;
  } else if (pctHormiga > 5) {
    ptsHormiga = Math.round((1 - (pctHormiga - 5) / 10) * 10);
  }
  const dimHormiga: DimensionScore = {
    puntos: Math.min(10, Math.max(0, ptsHormiga)),
    max: 10,
    porcentaje: Math.max(0, 100 - Math.round((pctHormiga / 15) * 100)),
    mensaje: pctHormiga <= 5 ? "Excelente control de gastos hormiga" : `Gastos hormiga representan el ${pctHormiga.toFixed(1)}% de tus gastos`,
  };

  // 5. Presupuesto (10 pts max)
  let ptsPresupuesto = 5; // Neutral si no se especifica
  if (presupuestadoMes && presupuestadoMes > 0 && gastadoPresupuestoMes !== undefined) {
    const ejecucion = (gastadoPresupuestoMes / presupuestadoMes) * 100;
    if (ejecucion <= 100) {
      ptsPresupuesto = 10;
    } else if (ejecucion <= 120) {
      ptsPresupuesto = 5;
    } else {
      ptsPresupuesto = 0;
    }
  }
  const dimPresupuesto: DimensionScore = {
    puntos: ptsPresupuesto,
    max: 10,
    porcentaje: (ptsPresupuesto / 10) * 100,
    mensaje: presupuestadoMes ? "Presupuesto monitoreado" : "Configura tu presupuesto para mejorar esta puntuación",
  };

  const totalScore = Math.min(
    100,
    Math.max(0, dimAhorro.puntos + dimDeuda.puntos + dimEmergencia.puntos + dimHormiga.puntos + dimPresupuesto.puntos)
  );

  let etiqueta: ScoreSalud["etiqueta"] = "Regular";
  let mensaje = "Tu salud financiera está en un nivel promedio.";

  if (totalScore >= 80) {
    etiqueta = "Excelente";
    mensaje = "¡Excelente disciplina! Tus hábitos financieros son sólidos.";
  } else if (totalScore >= 65) {
    etiqueta = "Bueno";
    mensaje = "Buen desempeño. Tienes margen para optimizar tu ahorro o presupuesto.";
  } else if (totalScore < 45) {
    etiqueta = "Crítico";
    mensaje = "Atención requerida. Revisa deudas y gastos para recuperar el equilibrio.";
  }

  return {
    score: totalScore,
    etiqueta,
    mensaje,
    deltaVsMesAnterior: scoreAnterior !== undefined ? totalScore - scoreAnterior : 0,
    confianza,
    dimensiones: {
      ahorro: dimAhorro,
      deuda: dimDeuda,
      emergencia: dimEmergencia,
      hormiga: dimHormiga,
      presupuesto: dimPresupuesto,
    },
  };
}

// ── KPIs no-★ (§5.11, catálogo #8-14) ───────────────────────────────────
// El dashboard del MVP solo muestra los ★ (documento maestro 5.11); estos
// quedan disponibles como funciones puras reutilizables -- mismo rigor
// (Dinero.js para todo lo monetario, umbrales del documento, sin números
// mágicos) para cuando Modo Avanzado/Reportes los conecte.

type Semaforo = "verde" | "amarillo" | "rojo";

/**
 * KPI #8 — Liquidez: activos líquidos ÷ gasto mensual promedio.
 * Umbrales spec: rojo <1 mes, amarillo 1-3 meses, verde >3 meses.
 */
export function calcularLiquidez(
  activosLiquidosExactos: MontoExacto,
  gastoMensualPromedioExacto: MontoExacto,
): { mesesLiquidez: number; semaforo: Semaforo } {
  const activosLiquidos = aRatio(activosLiquidosExactos);
  const gastoMensualPromedio = aRatio(gastoMensualPromedioExacto);
  if (gastoMensualPromedio <= 0) return { mesesLiquidez: 99, semaforo: "verde" };
  const mesesLiquidez = Math.round((activosLiquidos / gastoMensualPromedio) * 10) / 10;
  const semaforo: Semaforo = mesesLiquidez > 3 ? "verde" : mesesLiquidez >= 1 ? "amarillo" : "rojo";
  return { mesesLiquidez, semaforo };
}

/**
 * KPI #9 — Endeudamiento patrimonial: pasivos ÷ activos.
 * Umbrales spec: verde <30%, amarillo 30-50%, rojo >50%.
 */
export function calcularEndeudamientoPatrimonial(
  pasivosExactos: MontoExacto,
  activosExactos: MontoExacto,
): { pct: number; semaforo: Semaforo } {
  const pasivos = aRatio(pasivosExactos);
  const activos = aRatio(activosExactos);
  if (activos <= 0) return { pct: pasivos > 0 ? 100 : 0, semaforo: pasivos > 0 ? "rojo" : "verde" };
  const pct = Math.round((pasivos / activos) * 10000) / 100;
  const semaforo: Semaforo = pct < 30 ? "verde" : pct <= 50 ? "amarillo" : "rojo";
  return { pct, semaforo };
}

/**
 * KPI #4★ — Utilización de crédito: Σ saldos de tarjetas ÷ Σ límites.
 * Umbrales spec: verde <30%, amarillo 30-50%, rojo >50%.
 *
 * `semaforo: null` cuando no hay límite que consumir —ninguna tarjeta, o todas
 * sin límite declarado—, y no "verde". Un espacio sin tarjetas no está
 * gestionando bien su crédito: no tiene crédito. Pintarlo en verde felicitaría
 * por una disciplina que nadie está ejerciendo, y en el histórico del cierre
 * quedaría un semáforo verde indistinguible del de quien de verdad lo mantiene
 * bajo.
 *
 * Un saldo positivo sin límite conocido sí es rojo: es deuda revolvente cuya
 * presión no se puede medir, y ese es el caso malo, no el neutro.
 */
export function calcularUtilizacionCredito(
  saldosTarjetasExactos: MontoExacto,
  limitesTarjetasExactos: MontoExacto,
): { pct: number; semaforo: Semaforo | null } {
  const saldos = aRatio(saldosTarjetasExactos);
  const limites = aRatio(limitesTarjetasExactos);

  if (limites <= 0) {
    return saldos > 0 ? { pct: 100, semaforo: "rojo" } : { pct: 0, semaforo: null };
  }

  const pct = Math.round((saldos / limites) * 10000) / 100;
  const semaforo: Semaforo = pct < 30 ? "verde" : pct <= 50 ? "amarillo" : "rojo";
  return { pct, semaforo };
}

/**
 * KPI #7★ — Ejecución de presupuesto: gasto real ÷ presupuestado.
 * Umbrales spec: verde <80%, amarillo 80-100%, rojo >100%.
 *
 * Mismo criterio que arriba: sin presupuesto no hay plan contra el que medir
 * disciplina, así que `semaforo: null`. Devolver verde diría "vas perfecto"
 * a quien no ha planificado nada.
 *
 * Esta función no existía y el ratio vivía cableado dentro de
 * `calcularScoreSalud`, que es donde estaba el único lector. Por eso el KPI
 * ★ del catálogo no entraba en el cierre: no había nada reutilizable que
 * llamar.
 */
export function calcularEjecucionPresupuesto(
  gastoRealExacto: MontoExacto,
  presupuestadoExacto: MontoExacto,
): { pct: number; semaforo: Semaforo | null } {
  const gastoReal = aRatio(gastoRealExacto);
  const presupuestado = aRatio(presupuestadoExacto);

  if (presupuestado <= 0) return { pct: 0, semaforo: null };

  const pct = Math.round((gastoReal / presupuestado) * 10000) / 100;
  const semaforo: Semaforo = pct < 80 ? "verde" : pct <= 100 ? "amarillo" : "rojo";
  return { pct, semaforo };
}

/**
 * KPI #11 — Variación de gasto: (gasto mes ÷ gasto mes anterior) − 1.
 * Umbral spec (único definido en el documento): amarillo si > +10%.
 * Sin mes anterior con gasto (espacio nuevo) no hay base de comparación --
 * se reporta neutral, no se inventa una tendencia de la nada.
 */
export function calcularVariacionGasto(
  gastoMesExacto: MontoExacto,
  gastoMesAnteriorExacto: MontoExacto,
): { variacionPct: number; semaforo: Semaforo } {
  const gastoMes = aRatio(gastoMesExacto);
  const gastoMesAnterior = aRatio(gastoMesAnteriorExacto);
  if (gastoMesAnterior <= 0) return { variacionPct: 0, semaforo: "verde" };
  const variacionPct = Math.round(((gastoMes - gastoMesAnterior) / gastoMesAnterior) * 10000) / 100;
  const semaforo: Semaforo = variacionPct > 10 ? "amarillo" : "verde";
  return { variacionPct, semaforo };
}

export interface PuntoSerieHistorica {
  mes: string; // "YYYY-MM"
  ingresos: string; // NUMERIC string
  gastos: string;
}

export interface PromedioMovilResultado {
  ventanaMeses: number;
  promedioIngresos: string;
  promedioGastos: string;
  /** Puede ser menor a `ventanaMeses` si el espacio no tiene tanto historial todavía. */
  mesesUsados: number;
}

/**
 * KPI #12 — Ingreso/gasto promedio móvil (3, 6 y 12 meses por defecto).
 * `serie` debe venir ordenada cronológicamente ascendente (mismo contrato
 * que `getPromedioAcumulado().serie`, ya real y sin mocks). Cada ventana usa
 * los últimos N meses disponibles -- nunca rellena con ceros los que faltan.
 */
export function calcularPromedioMovil(
  serie: PuntoSerieHistorica[],
  ventanas: number[] = [3, 6, 12],
  moneda: CodigoMoneda = "DOP",
): PromedioMovilResultado[] {
  return ventanas.map((ventana) => {
    const tramo = serie.slice(-ventana);
    if (tramo.length === 0) {
      return { ventanaMeses: ventana, promedioIngresos: "0.00", promedioGastos: "0.00", mesesUsados: 0 };
    }
    const totalIngresos = Number(
      dineroToNumericString(sumarMontos(tramo.map((p) => numericStringToDinero(p.ingresos, moneda)))),
    );
    const totalGastos = Number(
      dineroToNumericString(sumarMontos(tramo.map((p) => numericStringToDinero(p.gastos, moneda)))),
    );
    return {
      ventanaMeses: ventana,
      promedioIngresos: (totalIngresos / tramo.length).toFixed(2),
      promedioGastos: (totalGastos / tramo.length).toFixed(2),
      mesesUsados: tramo.length,
    };
  });
}

export interface MetaProgreso {
  id: string;
  acumulado: string;
  objetivo: string;
  /** "YYYY-MM-DD" o null si la meta no tiene fecha objetivo definida. */
  fechaObjetivo: string | null;
  /** Aporte mensual planificado (NUMERIC string) o null si no está definido. */
  aportesMensuales: string | null;
}

export interface ProgresoMetasAgregado {
  progresoPct: number;
  totalAcumulado: string;
  totalObjetivo: string;
  /** Metas cuya fecha estimada (con el aporte planificado) excede su fecha objetivo. */
  metasEnRiesgo: number;
  semaforo: Semaforo;
}

/**
 * KPI #13 — Progreso de metas (acumulado ÷ objetivo, agregado), con
 * recálculo de riesgo por meta (doc: "🔴 si fecha estimada > fecha
 * objetivo"). La fecha estimada usa el aporte mensual planificado de cada
 * meta -- una meta sin fecha objetivo o sin aporte definido no se puede
 * evaluar en riesgo (no hay con qué comparar) y simplemente no cuenta.
 */
export function calcularProgresoMetasAgregado(
  metas: MetaProgreso[],
  moneda: CodigoMoneda = "DOP",
  hoy: Date = new Date(),
): ProgresoMetasAgregado {
  if (metas.length === 0) {
    return { progresoPct: 0, totalAcumulado: "0.00", totalObjetivo: "0.00", metasEnRiesgo: 0, semaforo: "verde" };
  }

  const totalAcumuladoD = sumarMontos(metas.map((m) => numericStringToDinero(m.acumulado, moneda)));
  const totalObjetivoD = sumarMontos(metas.map((m) => numericStringToDinero(m.objetivo, moneda)));
  const totalAcumuladoNum = Number(dineroToNumericString(totalAcumuladoD));
  const totalObjetivoNum = Number(dineroToNumericString(totalObjetivoD));
  const progresoPct = totalObjetivoNum > 0 ? Math.round((totalAcumuladoNum / totalObjetivoNum) * 10000) / 100 : 0;

  let metasEnRiesgo = 0;
  for (const m of metas) {
    if (!m.fechaObjetivo || !m.aportesMensuales) continue;
    const faltante = Number(m.objetivo) - Number(m.acumulado);
    const aporte = Number(m.aportesMensuales);
    if (faltante <= 0 || aporte <= 0) continue;
    const mesesRestantes = Math.ceil(faltante / aporte);
    const fechaEstimada = new Date(hoy.getFullYear(), hoy.getMonth() + mesesRestantes, hoy.getDate());
    // parseFechaLocal, no new Date(string): "YYYY-MM-DD" se interpretaría
    // como medianoche UTC y correría la fecha un día en timezones negativos
    // (RD es UTC-4) -- mismo criterio que el resto del proyecto (format.ts).
    if (fechaEstimada > parseFechaLocal(m.fechaObjetivo)) metasEnRiesgo++;
  }

  return {
    progresoPct,
    totalAcumulado: dineroToNumericString(totalAcumuladoD),
    totalObjetivo: dineroToNumericString(totalObjetivoD),
    metasEnRiesgo,
    semaforo: metasEnRiesgo > 0 ? "rojo" : "verde",
  };
}

/** KPI #14 — Intereses pagados acumulados: Σ porción interés de todos los pagos (informativo). */
export function calcularInteresesPagadosAcumulados(montosInteres: string[], moneda: CodigoMoneda = "DOP"): string {
  if (montosInteres.length === 0) return "0.00";
  return dineroToNumericString(sumarMontos(montosInteres.map((m) => numericStringToDinero(m, moneda))));
}
