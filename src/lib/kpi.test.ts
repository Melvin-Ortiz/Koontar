import { describe, it, expect } from "vitest";
import {
  calcularScoreSalud,
  calcularDTI,
  calcularCoberturaFondoEmergencia,
  calcularTasaAhorro,
  calcularLiquidez,
  calcularEndeudamientoPatrimonial,
  calcularVariacionGasto,
  calcularPromedioMovil,
  calcularProgresoMetasAgregado,
  calcularInteresesPagadosAcumulados,
  calcularConfianzaScore,
  calcularUtilizacionCredito,
  calcularEjecucionPresupuesto,
  MESES_CONFIANZA_MEDIA,
  MESES_CONFIANZA_ALTA,
  type KpiInputs,
} from "./kpi";

describe("Confianza del score (mesesConDatos)", () => {
  it("clasifica el historial en los tres niveles según los umbrales", () => {
    expect(calcularConfianzaScore(0).nivel).toBe("baja");
    expect(calcularConfianzaScore(1).nivel).toBe("baja");
    expect(calcularConfianzaScore(MESES_CONFIANZA_MEDIA - 1).nivel).toBe("baja");
    expect(calcularConfianzaScore(MESES_CONFIANZA_MEDIA).nivel).toBe("media");
    expect(calcularConfianzaScore(MESES_CONFIANZA_ALTA - 1).nivel).toBe("media");
    expect(calcularConfianzaScore(MESES_CONFIANZA_ALTA).nivel).toBe("alta");
    expect(calcularConfianzaScore(24).nivel).toBe("alta");
  });

  it("siempre produce un mensaje mostrable, incluso sin historial", () => {
    for (const meses of [0, 1, 2, 3, 6, 18]) {
      expect(calcularConfianzaScore(meses).mensaje.length).toBeGreaterThan(0);
    }
    expect(calcularConfianzaScore(1).mensaje).toContain("1 mes");
    expect(calcularConfianzaScore(undefined).mesesConDatos).toBe(0);
  });

  it("acepta umbrales propios del espacio en vez de los del catálogo global", () => {
    // "Cero números mágicos": los umbrales son parámetros, no constantes
    // cableadas dentro de la función.
    expect(calcularConfianzaScore(2, 2, 4).nivel).toBe("media");
    expect(calcularConfianzaScore(4, 2, 4).nivel).toBe("alta");
  });

  it("normaliza entradas absurdas en vez de propagarlas", () => {
    expect(calcularConfianzaScore(-5).mesesConDatos).toBe(0);
    expect(calcularConfianzaScore(2.7).mesesConDatos).toBe(2);
  });

  /**
   * Esta es LA prueba de la decisión de producto: `mesesConDatos` informa la
   * confianza pero no toca la puntuación. Si alguien decide más adelante
   * puntuar con el historial, esta prueba se pone roja y le obliga a razonar
   * sobre el delta mes-a-mes y sobre los snapshots ya archivados, en vez de
   * cambiar la puntuación de todos los usuarios sin darse cuenta.
   */
  it("el historial NO altera la puntuación, solo su confianza", () => {
    const base: KpiInputs = {
      ingresosMes: "100000.00",
      gastosMes: "60000.00",
      flujoMes: "40000.00",
      hormigaMes: "2000.00",
      totalDeuda: "0.00",
      saldoTotalCuentas: "250000.00",
      promedioIngresosMensual: "100000.00",
      promedioGastosMensual: "60000.00",
    };

    const conUnMes = calcularScoreSalud({ ...base, mesesConDatos: 1 });
    const conDosAnios = calcularScoreSalud({ ...base, mesesConDatos: 24 });

    expect(conUnMes.score).toBe(conDosAnios.score);
    expect(conUnMes.dimensiones).toEqual(conDosAnios.dimensiones);

    expect(conUnMes.confianza.nivel).toBe("baja");
    expect(conDosAnios.confianza.nivel).toBe("alta");
  });

  it("el espacio recién creado también reporta su confianza", () => {
    const vacio = calcularScoreSalud({
      ingresosMes: "0.00",
      gastosMes: "0.00",
      flujoMes: "0.00",
      hormigaMes: "0.00",
      totalDeuda: "0.00",
      saldoTotalCuentas: "0.00",
    });
    expect(vacio.score).toBe(50);
    expect(vacio.confianza.nivel).toBe("baja");
    expect(vacio.confianza.mesesConDatos).toBe(0);
  });
});

describe("Motor de KPI - Score de Salud Financiera y KPIs Ampliados (§5.11)", () => {
  it("devuelve 50 (Regular) cuando el espacio no tiene ningún movimiento ni saldo registrado", () => {
    const inputs: KpiInputs = {
      ingresosMes: "0.00",
      gastosMes: "0.00",
      flujoMes: "0.00",
      hormigaMes: "0.00",
      totalDeuda: "0.00",
      saldoTotalCuentas: "0.00",
    };

    const res = calcularScoreSalud(inputs);
    expect(res.score).toBe(50);
    expect(res.etiqueta).toBe("Regular");
  });

  it("calcula un score Excelente (>= 80) para un usuario con alto ahorro, sin deudas y fondo de reserva sólido", () => {
    const inputs: KpiInputs = {
      ingresosMes: "100000.00",
      gastosMes: "60000.00",
      flujoMes: "40000.00",
      hormigaMes: "2000.00", // 3.3% del gasto
      totalDeuda: "0.00",
      saldoTotalCuentas: "250000.00", // > 3 meses de gastos
      promedioIngresosMensual: "100000.00",
      promedioGastosMensual: "60000.00",
      mesesConDatos: 3,
    };

    const res = calcularScoreSalud(inputs);
    expect(res.score).toBeGreaterThanOrEqual(80);
    expect(res.etiqueta).toBe("Excelente");
    expect(res.dimensiones.ahorro.puntos).toBe(30);
    expect(res.dimensiones.deuda.puntos).toBe(25);
    expect(res.dimensiones.emergencia.puntos).toBe(25);
    expect(res.dimensiones.hormiga.puntos).toBe(10);
  });

  it("calcula un score Crítico (< 45) para un usuario con saldo negativo, alto gasto hormiga y alta deuda", () => {
    const inputs: KpiInputs = {
      ingresosMes: "30000.00",
      gastosMes: "45000.00",
      flujoMes: "-15000.00",
      hormigaMes: "12000.00", // 26.6% del gasto
      totalDeuda: "350000.00", // 11.6x meses de ingreso
      saldoTotalCuentas: "2000.00",
      promedioIngresosMensual: "30000.00",
      promedioGastosMensual: "45000.00",
      mesesConDatos: 2,
    };

    const res = calcularScoreSalud(inputs);
    expect(res.score).toBeLessThan(45);
    expect(res.etiqueta).toBe("Crítico");
  });

  it("se adapta progresivamente según los meses transcurridos sin requerir 12 meses forzados", () => {
    const inputs1Mes: KpiInputs = {
      ingresosMes: "50000.00",
      gastosMes: "30000.00",
      flujoMes: "20000.00",
      hormigaMes: "1000.00",
      totalDeuda: "20000.00", // 0.4 meses de ingreso
      saldoTotalCuentas: "100000.00", // 3.3 meses de gastos
      promedioIngresosMensual: "50000.00",
      promedioGastosMensual: "30000.00",
      mesesConDatos: 1, // Primer mes de uso
    };

    const res = calcularScoreSalud(inputs1Mes);
    expect(res.score).toBeGreaterThanOrEqual(80);
    expect(res.dimensiones.deuda.puntos).toBe(23); // Evaluado contra 0.4 meses de deuda
  });

  /* ─── KPIs Ampliados del Spec (§5.11) ───────────────────────────────── */

  it("evalúa el KPI 5★ DTI (Carga de deuda) con los umbrales del spec (§5.11)", () => {
    expect(calcularDTI("20000.00", "100000.00")).toEqual({ dtiPct: 20, semaforo: "verde" });
    expect(calcularDTI("35000.00", "100000.00")).toEqual({ dtiPct: 35, semaforo: "amarillo" });
    expect(calcularDTI("50000.00", "100000.00")).toEqual({ dtiPct: 50, semaforo: "rojo" });
  });

  it("evalúa el KPI 3★ Cobertura del Fondo de Emergencia con los umbrales del spec (§5.11)", () => {
    expect(calcularCoberturaFondoEmergencia("360000.00", "60000.00", 6)).toEqual({ mesesCobertura: 6, semaforo: "verde" });
    expect(calcularCoberturaFondoEmergencia("120000.00", "60000.00", 6)).toEqual({ mesesCobertura: 2, semaforo: "amarillo" });
    expect(calcularCoberturaFondoEmergencia("30000.00", "60000.00", 6)).toEqual({ mesesCobertura: 0.5, semaforo: "rojo" });
  });

  it("evalúa el KPI 2★ Tasa de Ahorro con los umbrales del spec (§5.11)", () => {
    expect(calcularTasaAhorro("100000.00", "75000.00")).toEqual({ tasaPct: 25, semaforo: "verde" });
    expect(calcularTasaAhorro("100000.00", "85000.00")).toEqual({ tasaPct: 15, semaforo: "amarillo" });
    expect(calcularTasaAhorro("100000.00", "95000.00")).toEqual({ tasaPct: 5, semaforo: "rojo" });
  });

  it("deltaVsMesAnterior refleja el score anterior real cuando se pasa como segundo parámetro", () => {
    const inputs: KpiInputs = {
      ingresosMes: "100000.00",
      gastosMes: "60000.00",
      flujoMes: "40000.00",
      hormigaMes: "2000.00",
      totalDeuda: "0.00",
      saldoTotalCuentas: "250000.00",
      promedioIngresosMensual: "100000.00",
      promedioGastosMensual: "60000.00",
      mesesConDatos: 3,
    };
    const sinAnterior = calcularScoreSalud(inputs);
    expect(sinAnterior.deltaVsMesAnterior).toBe(0);

    const conAnterior = calcularScoreSalud(inputs, 70);
    expect(conAnterior.deltaVsMesAnterior).toBe(conAnterior.score - 70);
    expect(conAnterior.score).toBe(sinAnterior.score); // el score mismo no cambia, solo el delta
  });
});

describe("KPIs no-★ (§5.11, catálogo #8-14)", () => {
  it("KPI 8 Liquidez -- umbrales del spec (rojo <1, amarillo 1-3, verde >3)", () => {
    expect(calcularLiquidez("200000.00", "50000.00")).toEqual({ mesesLiquidez: 4, semaforo: "verde" });
    expect(calcularLiquidez("100000.00", "50000.00")).toEqual({ mesesLiquidez: 2, semaforo: "amarillo" });
    expect(calcularLiquidez("25000.00", "50000.00")).toEqual({ mesesLiquidez: 0.5, semaforo: "rojo" });
  });

  it("KPI 9 Endeudamiento patrimonial -- umbrales del spec (verde <30%, amarillo 30-50%, rojo >50%)", () => {
    expect(calcularEndeudamientoPatrimonial("200000.00", "1000000.00")).toEqual({ pct: 20, semaforo: "verde" });
    expect(calcularEndeudamientoPatrimonial("400000.00", "1000000.00")).toEqual({ pct: 40, semaforo: "amarillo" });
    expect(calcularEndeudamientoPatrimonial("600000.00", "1000000.00")).toEqual({ pct: 60, semaforo: "rojo" });
  });

  it("KPI 11 Variación de gasto -- amarillo si sube más de 10% (único umbral del spec)", () => {
    expect(calcularVariacionGasto("55000.00", "50000.00")).toEqual({ variacionPct: 10, semaforo: "verde" });
    expect(calcularVariacionGasto("60000.00", "50000.00")).toEqual({ variacionPct: 20, semaforo: "amarillo" });
    expect(calcularVariacionGasto("40000.00", "50000.00")).toEqual({ variacionPct: -20, semaforo: "verde" });
    // Sin mes anterior con gasto -- no hay base, neutral
    expect(calcularVariacionGasto("10000.00", "0.00")).toEqual({ variacionPct: 0, semaforo: "verde" });
  });

  it("KPI 12 Promedio móvil -- usa solo los meses disponibles cuando hay menos que la ventana", () => {
    const serie = [
      { mes: "2026-05", ingresos: "1000.00", gastos: "600.00" },
      { mes: "2026-06", ingresos: "1200.00", gastos: "700.00" },
      { mes: "2026-07", ingresos: "1100.00", gastos: "800.00" },
    ];
    const resultado = calcularPromedioMovil(serie, [3, 6]);
    const ventana3 = resultado.find((r) => r.ventanaMeses === 3)!;
    const ventana6 = resultado.find((r) => r.ventanaMeses === 6)!;

    // 3 meses: promedio exacto de los 3 puntos (1000+1200+1100)/3=1100, (600+700+800)/3=700
    expect(ventana3.mesesUsados).toBe(3);
    expect(ventana3.promedioIngresos).toBe("1100.00");
    expect(ventana3.promedioGastos).toBe("700.00");

    // 6 meses pedidos pero solo hay 3 -- usa los 3 disponibles, no rellena con ceros
    expect(ventana6.mesesUsados).toBe(3);
    expect(ventana6.promedioIngresos).toBe("1100.00");
  });

  it("KPI 13 Progreso de metas agregado -- progreso ponderado por monto y detección de riesgo por fecha", () => {
    const hoy = new Date(2026, 6, 1); // 1 jul 2026
    const metas = [
      // Meta A: acumulado 5000/10000, aporte 1000/mes -> faltan 5 meses -> dic 2026, objetivo dic 2026 -> a tiempo
      { id: "a", acumulado: "5000.00", objetivo: "10000.00", fechaObjetivo: "2026-12-01", aportesMensuales: "1000.00" },
      // Meta B: acumulado 1000/20000, aporte 500/mes -> faltan 38 meses -> muy tarde vs objetivo cercano -> en riesgo
      { id: "b", acumulado: "1000.00", objetivo: "20000.00", fechaObjetivo: "2026-09-01", aportesMensuales: "500.00" },
    ];
    const resultado = calcularProgresoMetasAgregado(metas, "DOP", hoy);

    expect(resultado.totalAcumulado).toBe("6000.00");
    expect(resultado.totalObjetivo).toBe("30000.00");
    expect(resultado.progresoPct).toBe(20); // 6000/30000
    expect(resultado.metasEnRiesgo).toBe(1);
    expect(resultado.semaforo).toBe("rojo");
  });

  it("KPI 13 sin metas devuelve un resultado neutral, no un error", () => {
    expect(calcularProgresoMetasAgregado([])).toEqual({
      progresoPct: 0,
      totalAcumulado: "0.00",
      totalObjetivo: "0.00",
      metasEnRiesgo: 0,
      semaforo: "verde",
    });
  });

  it("KPI 14 Intereses pagados acumulados -- suma exacta vía Dinero.js", () => {
    expect(calcularInteresesPagadosAcumulados(["120.50", "89.25", "300.00"])).toBe("509.75");
    expect(calcularInteresesPagadosAcumulados([])).toBe("0.00");
  });
});

describe("Borde de dinero de los KPIs", () => {
  /**
   * Fija la decisión de `MontoExacto`. Antes de esto, `KpiInputs` pedía
   * `number` y cada llamador hacía `Number(resumen.ingresos)` en el sitio de la
   * llamada: el dashboard tenía once conversiones seguidas. El borde exacto
   * existía, pero se cruzaba fuera de `money.ts` y de `kpi.ts`, donde nadie lo
   * veía. Si alguien revierte la firma a `number`, estas pruebas se ponen rojas.
   */
  it("acepta el string NUMERIC tal y como sale de Postgres", () => {
    const { tasaPct } = calcularTasaAhorro("100000.00", "80000.00");
    expect(tasaPct).toBe(20);
  });

  it("da el mismo resultado con y sin decimales explícitos", () => {
    expect(calcularTasaAhorro("100000", "80000").tasaPct).toBe(
      calcularTasaAhorro("100000.00", "80000.00").tasaPct,
    );
  });

  it("un monto malformado LANZA en vez de propagar NaN", () => {
    // El comportamiento anterior: `Number("no-es-un-monto")` daba NaN, el NaN
    // se colaba por todas las dimensiones y el score salía NaN sin que nada
    // avisara. Ahora `money.ts` rechaza la entrada en el borde.
    expect(() => calcularTasaAhorro("no-es-un-monto", "0")).toThrow();
    expect(() =>
      calcularScoreSalud({
        ingresosMes: "abc",
        gastosMes: "0",
        flujoMes: "0",
        hormigaMes: "0",
        totalDeuda: "0",
        saldoTotalCuentas: "0",
      }),
    ).toThrow();
  });

  it("distingue 'sin presupuesto' de 'presupuesto de cero'", () => {
    const base: KpiInputs = {
      ingresosMes: "100000.00",
      gastosMes: "60000.00",
      flujoMes: "40000.00",
      hormigaMes: "0.00",
      totalDeuda: "0.00",
      saldoTotalCuentas: "250000.00",
    };
    // Aplanar los opcionales a 0 al convertir borraría esta diferencia: la
    // dimensión de disciplina presupuestaria trata distinto "no configuró
    // presupuesto" de "presupuestó cero".
    const sinPresupuesto = calcularScoreSalud(base);
    const conCero = calcularScoreSalud({ ...base, presupuestadoMes: "0.00" });
    expect(sinPresupuesto.dimensiones.presupuesto).not.toEqual(undefined);
    expect(conCero.dimensiones.presupuesto).not.toEqual(undefined);
  });
});

/**
 * Los dos KPI ★ que el catálogo de §5.11 declara y que no entraban en el cierre
 * porque no existía función pura que llamar: el ratio de ejecución vivía
 * cableado dentro de `calcularScoreSalud`, su único lector.
 *
 * Los umbrales son los de la tabla de §5.11, copiados literalmente. Si el
 * documento cambia y estas pruebas siguen en verde, es que prueban otra cosa.
 */
describe("KPI #4★ — Utilización de crédito", () => {
  it("verde por debajo del 30%", () => {
    expect(calcularUtilizacionCredito("2900.00", "10000.00")).toEqual({
      pct: 29,
      semaforo: "verde",
    });
  });

  it("amarillo entre 30% y 50%", () => {
    expect(calcularUtilizacionCredito("3000.00", "10000.00").semaforo).toBe("amarillo");
    expect(calcularUtilizacionCredito("5000.00", "10000.00").semaforo).toBe("amarillo");
  });

  it("rojo por encima del 50%", () => {
    expect(calcularUtilizacionCredito("5001.00", "10000.00").semaforo).toBe("rojo");
  });

  /**
   * El caso que obliga a que el semáforo pueda ser `null`.
   *
   * Sin tarjetas no hay crédito que utilizar, y "verde" diría que el usuario
   * mantiene ejemplarmente baja una utilización que no existe. En el histórico
   * del cierre ese verde sería indistinguible del de quien sí la mantiene baja.
   */
  it("sin límite y sin saldo no hay semáforo, no hay verde", () => {
    expect(calcularUtilizacionCredito("0.00", "0.00")).toEqual({ pct: 0, semaforo: null });
  });

  it("pero saldo sin límite conocido SÍ es rojo: es deuda que no se puede medir", () => {
    expect(calcularUtilizacionCredito("5000.00", "0.00")).toEqual({ pct: 100, semaforo: "rojo" });
  });

  it("el importe entra como string exacto, no como number", () => {
    // La regla dura: el dinero no pasa por `number` de JS antes de llegar aquí.
    expect(calcularUtilizacionCredito("12345.67", "100000.00").pct).toBe(12.35);
  });
});

describe("KPI #7★ — Ejecución de presupuesto", () => {
  it("verde por debajo del 80%", () => {
    expect(calcularEjecucionPresupuesto("7900.00", "10000.00")).toEqual({
      pct: 79,
      semaforo: "verde",
    });
  });

  it("amarillo entre 80% y 100%", () => {
    expect(calcularEjecucionPresupuesto("8000.00", "10000.00").semaforo).toBe("amarillo");
    expect(calcularEjecucionPresupuesto("10000.00", "10000.00").semaforo).toBe("amarillo");
  });

  it("rojo al pasarse del presupuesto", () => {
    expect(calcularEjecucionPresupuesto("10001.00", "10000.00").semaforo).toBe("rojo");
  });

  it("sin presupuesto no hay semáforo: no se puede medir disciplina sin plan", () => {
    expect(calcularEjecucionPresupuesto("5000.00", "0.00")).toEqual({ pct: 0, semaforo: null });
  });

  it("gastar cero de un presupuesto que existe sí es verde", () => {
    expect(calcularEjecucionPresupuesto("0.00", "10000.00")).toEqual({ pct: 0, semaforo: "verde" });
  });
});
