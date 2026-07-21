import { describe, it, expect } from "vitest";
import { calcularScoreSalud, type KpiInputs } from "./kpi";

describe("Motor de KPI - Score de Salud Financiera (kpi.ts)", () => {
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
    expect(res.dimensiones.deuda.puntos).toBe(25); // Evaluado contra el ingreso mensual real acumulado
  });
});
