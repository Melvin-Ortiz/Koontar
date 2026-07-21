import { describe, it, expect } from "vitest";
import {
  calcularScoreSalud,
  calcularDTI,
  calcularCoberturaFondoEmergencia,
  calcularTasaAhorro,
  type KpiInputs,
} from "./kpi";

describe("Motor de KPI - Score de Salud Financiera y KPIs Ampliados (§5.11)", () => {
  it("devuelve 50 (Regular) cuando el espacio no tiene ningún movimiento ni saldo registrado", () => {
    const inputs: KpiInputs = {
      ingresosMes: 0,
      gastosMes: 0,
      flujoMes: 0,
      hormigaMes: 0,
      totalDeuda: 0,
      saldoTotalCuentas: 0,
    };

    const res = calcularScoreSalud(inputs);
    expect(res.score).toBe(50);
    expect(res.etiqueta).toBe("Regular");
  });

  it("calcula un score Excelente (>= 80) para un usuario con alto ahorro, sin deudas y fondo de reserva sólido", () => {
    const inputs: KpiInputs = {
      ingresosMes: 100000,
      gastosMes: 60000,
      flujoMes: 40000,
      hormigaMes: 2000, // 3.3% del gasto
      totalDeuda: 0,
      saldoTotalCuentas: 250000, // > 3 meses de gastos
      promedioIngresosMensual: 100000,
      promedioGastosMensual: 60000,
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
      ingresosMes: 30000,
      gastosMes: 45000,
      flujoMes: -15000,
      hormigaMes: 12000, // 26.6% del gasto
      totalDeuda: 350000, // 11.6x meses de ingreso
      saldoTotalCuentas: 2000,
      promedioIngresosMensual: 30000,
      promedioGastosMensual: 45000,
      mesesConDatos: 2,
    };

    const res = calcularScoreSalud(inputs);
    expect(res.score).toBeLessThan(45);
    expect(res.etiqueta).toBe("Crítico");
  });

  it("se adapta progresivamente según los meses transcurridos sin requerir 12 meses forzados", () => {
    const inputs1Mes: KpiInputs = {
      ingresosMes: 50000,
      gastosMes: 30000,
      flujoMes: 20000,
      hormigaMes: 1000,
      totalDeuda: 20000, // 0.4 meses de ingreso
      saldoTotalCuentas: 100000, // 3.3 meses de gastos
      promedioIngresosMensual: 50000,
      promedioGastosMensual: 30000,
      mesesConDatos: 1, // Primer mes de uso
    };

    const res = calcularScoreSalud(inputs1Mes);
    expect(res.score).toBeGreaterThanOrEqual(80);
    expect(res.dimensiones.deuda.puntos).toBe(23); // Evaluado contra 0.4 meses de deuda
  });

  /* ─── KPIs Ampliados del Spec (§5.11) ───────────────────────────────── */

  it("evalúa el KPI 5★ DTI (Carga de deuda) con los umbrales del spec (§5.11)", () => {
    expect(calcularDTI(20000, 100000)).toEqual({ dtiPct: 20, semaforo: "verde" });
    expect(calcularDTI(35000, 100000)).toEqual({ dtiPct: 35, semaforo: "amarillo" });
    expect(calcularDTI(50000, 100000)).toEqual({ dtiPct: 50, semaforo: "rojo" });
  });

  it("evalúa el KPI 3★ Cobertura del Fondo de Emergencia con los umbrales del spec (§5.11)", () => {
    expect(calcularCoberturaFondoEmergencia(360000, 60000, 6)).toEqual({ mesesCobertura: 6, semaforo: "verde" });
    expect(calcularCoberturaFondoEmergencia(120000, 60000, 6)).toEqual({ mesesCobertura: 2, semaforo: "amarillo" });
    expect(calcularCoberturaFondoEmergencia(30000, 60000, 6)).toEqual({ mesesCobertura: 0.5, semaforo: "rojo" });
  });

  it("evalúa el KPI 2★ Tasa de Ahorro con los umbrales del spec (§5.11)", () => {
    expect(calcularTasaAhorro(100000, 75000)).toEqual({ tasaPct: 25, semaforo: "verde" });
    expect(calcularTasaAhorro(100000, 85000)).toEqual({ tasaPct: 15, semaforo: "amarillo" });
    expect(calcularTasaAhorro(100000, 95000)).toEqual({ tasaPct: 5, semaforo: "rojo" });
  });
});
