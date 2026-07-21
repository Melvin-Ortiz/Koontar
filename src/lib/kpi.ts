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

  // 2. Ratio Deuda vs Ingreso Mensual (25 pts max) — Comparado progresivamente por meses transcurridos
  const ingresoBaseMensual = promedioIngresosMensual && promedioIngresosMensual > 0 ? promedioIngresosMensual : ingresosMes;
  let ptsDeuda = 25;
  let ratioDeuda = 0;
  if (totalDeuda > 0) {
    if (ingresoBaseMensual > 0) {
      // Deuda expresada en meses de ingreso
      ratioDeuda = totalDeuda / ingresoBaseMensual;
      if (ratioDeuda <= 1) {
        ptsDeuda = 25;
      } else if (ratioDeuda <= 3) {
        ptsDeuda = 18;
      } else if (ratioDeuda <= 6) {
        ptsDeuda = 10;
      } else {
        ptsDeuda = 3;
      }
    } else {
      ptsDeuda = 5; // Hay deuda pero no hay ingresos registrados aún
    }
  }
  const dimDeuda: DimensionScore = {
    puntos: ptsDeuda,
    max: 25,
    porcentaje: Math.round((ptsDeuda / 25) * 100),
    mensaje: totalDeuda === 0 ? "Libre de deudas" : `Deuda equivalente a ${ratioDeuda.toFixed(1)} meses de ingreso`,
  };

  // 3. Fondo de Emergencia (25 pts max) — Cobertura de 3 a 6 meses de gasto promedio
  const gastoBaseMensual = promedioGastosMensual && promedioGastosMensual > 0 ? promedioGastosMensual : gastosMes;
  let ptsEmergencia = 0;
  let mesesCobertura = 0;
  if (gastoBaseMensual > 0) {
    mesesCobertura = saldoTotalCuentas / gastoBaseMensual;
    if (mesesCobertura >= 3) {
      ptsEmergencia = 25;
    } else if (mesesCobertura >= 1) {
      ptsEmergencia = 15;
    } else if (mesesCobertura > 0) {
      ptsEmergencia = Math.round((mesesCobertura / 1) * 15);
    }
  } else if (saldoTotalCuentas > 0) {
    ptsEmergencia = 25; // Tiene dinero en cuentas y cero gastos
  }
  const dimEmergencia: DimensionScore = {
    puntos: ptsEmergencia,
    max: 25,
    porcentaje: Math.min(100, Math.round((mesesCobertura / 3) * 100)),
    mensaje: mesesCobertura >= 3 ? "Fondo de reserva sólido (3+ meses)" : `Cubre ${mesesCobertura.toFixed(1)} meses de gastos`,
  };

  // 4. Control de Gasto Hormiga (10 pts max) — Meta: < 5% de los gastos del mes
  let ptsHormiga = 10;
  let pctHormiga = 0;
  if (gastosMes > 0) {
    pctHormiga = (hormigaMes / gastosMes) * 100;
    if (pctHormiga <= 5) {
      ptsHormiga = 10;
    } else if (pctHormiga <= 15) {
      ptsHormiga = 6;
    } else {
      ptsHormiga = 2;
    }
  }
  const dimHormiga: DimensionScore = {
    puntos: ptsHormiga,
    max: 10,
    porcentaje: Math.round(pctHormiga),
    mensaje: pctHormiga <= 5 ? "Gasto hormiga bajo control" : `${pctHormiga.toFixed(1)}% de tus gastos son compras hormiga`,
  };

  // 5. Disciplina Presupuestaria (10 pts max)
  let ptsPresupuesto = 5;
  let pctPresupuesto = 0;
  if (presupuestadoMes && presupuestadoMes > 0) {
    const gastado = gastadoPresupuestoMes ?? gastosMes;
    pctPresupuesto = (gastado / presupuestadoMes) * 100;
    if (pctPresupuesto <= 95) {
      ptsPresupuesto = 10;
    } else if (pctPresupuesto <= 105) {
      ptsPresupuesto = 7;
    } else {
      ptsPresupuesto = 2;
    }
  }
  const dimPresupuesto: DimensionScore = {
    puntos: ptsPresupuesto,
    max: 10,
    porcentaje: Math.round(pctPresupuesto),
    mensaje: presupuestadoMes ? `${pctPresupuesto.toFixed(0)}% del presupuesto consumido` : "Sin límites de presupuesto configurados",
  };

  const totalScore = Math.min(
    100,
    Math.max(
      0,
      dimAhorro.puntos + dimDeuda.puntos + dimEmergencia.puntos + dimHormiga.puntos + dimPresupuesto.puntos
    )
  );

  let etiqueta: ScoreSalud["etiqueta"] = "Regular";
  let mensaje = "Atención a tus gastos y ahorros";

  if (totalScore >= 80) {
    etiqueta = "Excelente";
    mensaje = "¡Excelente salud financiera! Vas por gran camino";
  } else if (totalScore >= 65) {
    etiqueta = "Bueno";
    mensaje = "Buena gestión, con margen para optimizar";
  } else if (totalScore >= 45) {
    etiqueta = "Regular";
    mensaje = "Atención a tus consumos y compromisos";
  } else {
    etiqueta = "Crítico";
    mensaje = "Necesitas tomar medidas para ajustar tus finanzas";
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
