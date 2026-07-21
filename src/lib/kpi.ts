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

export interface KpiInputs {
  ingresosMes: number;
  gastosMes: number;
  flujoMes: number;
  hormigaMes: number;
  totalDeuda: number;
  saldoTotalCuentas: number;
  presupuestadoMes?: number;
  gastadoPresupuestoMes?: number;
  /** Promedio histórico de ingresos mensuales por los meses transcurridos */
  promedioIngresosMensual?: number;
  /** Promedio histórico de gastos mensuales por los meses transcurridos */
  promedioGastosMensual?: number;
  /** Cantidad de meses/períodos con actividad en el sistema */
  mesesConDatos?: number;
}

export interface DimensionScore {
  puntos: number;
  max: number;
  porcentaje: number;
  mensaje: string;
}

export interface ScoreSalud {
  score: number; // 0 - 100
  etiqueta: "Excelente" | "Bueno" | "Regular" | "Crítico";
  mensaje: string;
  deltaVsMesAnterior: number;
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
export function calcularDTI(cuotasMensuales: number, ingresoMensual: number): { dtiPct: number; semaforo: "verde" | "amarillo" | "rojo" } {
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
  fondoDisponible: number,
  gastoMensualBase: number,
  mesesObjetivo: number = 6
): { mesesCobertura: number; semaforo: "verde" | "amarillo" | "rojo" } {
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
export function calcularTasaAhorro(ingresos: number, gastos: number): { tasaPct: number; semaforo: "verde" | "amarillo" | "rojo" } {
  if (ingresos <= 0) return { tasaPct: 0, semaforo: "rojo" };
  const tasaPct = Math.round(((ingresos - gastos) / ingresos) * 10000) / 100;
  const semaforo = tasaPct > 20 ? "verde" : tasaPct >= 10 ? "amarillo" : "rojo";
  return { tasaPct, semaforo };
}

export function calcularScoreSalud(inputs: KpiInputs): ScoreSalud {
  const {
    ingresosMes,
    gastosMes,
    flujoMes,
    hormigaMes,
    totalDeuda,
    saldoTotalCuentas,
    presupuestadoMes,
    gastadoPresupuestoMes,
    promedioIngresosMensual,
    promedioGastosMensual,
    mesesConDatos = 1,
  } = inputs;

  // Si no hay ingresos ni gastos ni cuentas (espacio recién creado), devolver estado neutral inicial
  if (ingresosMes === 0 && gastosMes === 0 && saldoTotalCuentas === 0 && totalDeuda === 0) {
    return {
      score: 50,
      etiqueta: "Regular",
      mensaje: "Comienza a registrar movimientos para evaluar tu salud financiera",
      deltaVsMesAnterior: 0,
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
    deltaVsMesAnterior: 0,
    dimensiones: {
      ahorro: dimAhorro,
      deuda: dimDeuda,
      emergencia: dimEmergencia,
      hormiga: dimHormiga,
      presupuesto: dimPresupuesto,
    },
  };
}
