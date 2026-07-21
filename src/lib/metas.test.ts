import { describe, it, expect } from "vitest";
import { calcularCuotaMeta, calcularPeriodosEstimadosMeta } from "./metas";

/**
 * Fixtures del documento maestro (§5.6.3):
 * - Cuota necesaria: A = (M - S) / n
 * - Períodos estimados: n = (M - S) / A
 */
describe("Cálculo y Proyección de Metas (§5.6.3)", () => {
  it("calcula la cuota periódica requerida para lograr la meta", () => {
    // Meta RD$120,000, Acumulado RD$20,000, 10 períodos restantes
    // Cuota = (120,000 - 20,000) / 10 = 10,000 por período
    const cuota = calcularCuotaMeta(120000, 20000, 10);
    expect(cuota).toBe(10000);
  });

  it("calcula los períodos necesarios dado un aporte periódico", () => {
    // Meta RD$100,000, Acumulado RD$25,000, Aporte RD$5,000
    // Períodos = (100,000 - 25,000) / 5,000 = 15 períodos
    const periodos = calcularPeriodosEstimadosMeta(100000, 25000, 5000);
    expect(periodos).toBe(15);
  });
});
