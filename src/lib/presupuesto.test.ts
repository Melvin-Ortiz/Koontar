import { describe, it, expect } from "vitest";
import {
  calcularPresupuestoPorcentual,
  validarZeroBasedBudget,
  calcularVarianzaPresupuesto,
} from "./presupuesto";

/**
 * Fixtures del documento maestro (§5.2.1, §5.2.7):
 * - Ingreso de RD$100,000 con plantilla 50/30/20 -> Necesidades RD$50,000, Deseos RD$30,000, Ahorro RD$20,000
 * - Ingreso de RD$100,000 con plantilla 70/20/10 -> Necesidades RD$70,000, Ahorro RD$30,000
 * - Presupuesto Base Cero: Remanente === 0
 */
describe("Motor de Presupuestos Multi-Método (§5.2)", () => {
  it("aplica la plantilla 50/30/20 correctamente (§5.2.7)", () => {
    const res = calcularPresupuestoPorcentual(100000, "50/30/20");
    expect(res.necesidades).toBe(50000);
    expect(res.deseos).toBe(30000);
    expect(res.ahorro).toBe(20000);
  });

  it("aplica la plantilla 70/20/10 correctamente (§5.2.7)", () => {
    const res = calcularPresupuestoPorcentual(100000, "70/20/10");
    expect(res.necesidades).toBe(70000);
    expect(res.deseos).toBe(0);
    expect(res.ahorro).toBe(30000);
  });

  it("valida el cumplimiento de Presupuesto Base Cero ZBB (§5.2.1)", () => {
    const zbbValido = validarZeroBasedBudget(100000, 100000);
    expect(zbbValido.esZBB).toBe(true);
    expect(zbbValido.remanente).toBe(0);

    const zbbInvalido = validarZeroBasedBudget(100000, 85000);
    expect(zbbInvalido.esZBB).toBe(false);
    expect(zbbInvalido.remanente).toBe(15000);
  });

  it("calcula el análisis de varianza del presupuesto (§5.2.8)", () => {
    // Presupuestado 10,000, Real 12,000 -> Excedido por 2,000 (+20%)
    const v = calcularVarianzaPresupuesto(10000, 12000);
    expect(v.varianza).toBe(2000);
    expect(v.varianzaPct).toBe(20);
    expect(v.excedido).toBe(true);
  });
});
