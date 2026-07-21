import { describe, it, expect } from "vitest";
import {
  calcularTEA,
  calcularCuotaFrancesa,
  generarTablaAmortizacion,
  ordenarDeudasEstrategia,
  type DeudaEstrategia,
} from "./amortizacion";

/**
 * Fixtures exactos del documento maestro (§5.4.2, §5.4.3, §5.4.4):
 * - TNA 24% con capitalización mensual -> i = 2% -> TEA = 26.82%
 * - Préstamo P = 100,000, i = 0.02, n = 12 -> Cuota = 9,455.96
 */
describe("Amortización de Deudas y Créditos (§5.4)", () => {
  it("calcula la TEA exacta dada una TNA del 24% (§5.4.2)", () => {
    const tea = calcularTEA(0.24);
    // (1 + 0.02)^12 - 1 = 0.26824179...
    expect(tea).toBeCloseTo(0.26824, 4);
  });

  it("calcula la cuota fija mensual del método francés según ejemplo spec (§5.4.3)", () => {
    // Principal = 100,000, TNA = 24% (mensual 2%), 12 cuotas
    const cuota = calcularCuotaFrancesa(100000, 0.02, 12);
    expect(cuota).toBe(9455.96);
  });

  it("desglosa el primer período de amortización correctamente (§5.4.3)", () => {
    const tabla = generarTablaAmortizacion(100000, 0.02, 12);
    expect(tabla).toHaveLength(12);

    const p1 = tabla[0];
    expect(p1.saldoInicial).toBe(100000);
    expect(p1.interes).toBe(2000); // 100,000 * 0.02
    expect(p1.capital).toBe(7455.96); // 9455.96 - 2000
    expect(p1.saldoFinal).toBe(92544.04);
  });

  it("ordena deudas por Bola de Nieve (menor saldo primero) (§5.4.4)", () => {
    const deudas: DeudaEstrategia[] = [
      { id: "1", nombre: "Tarjeta A", saldo: 45000, tasaMensual: 0.04, pagoMinimo: 2000 },
      { id: "2", nombre: "Préstamo B", saldo: 15000, tasaMensual: 0.02, pagoMinimo: 1000 },
      { id: "3", nombre: "Tarjeta C", saldo: 80000, tasaMensual: 0.05, pagoMinimo: 4000 },
    ];

    const ordenadas = ordenarDeudasEstrategia(deudas, "bola_de_nieve");
    expect(ordenadas[0].nombre).toBe("Préstamo B"); // 15,000
    expect(ordenadas[1].nombre).toBe("Tarjeta A");  // 45,000
    expect(ordenadas[2].nombre).toBe("Tarjeta C");  // 80,000
  });

  it("ordena deudas por Avalancha (mayor tasa primero) (§5.4.4)", () => {
    const deudas: DeudaEstrategia[] = [
      { id: "1", nombre: "Tarjeta A", saldo: 45000, tasaMensual: 0.04, pagoMinimo: 2000 },
      { id: "2", nombre: "Préstamo B", saldo: 15000, tasaMensual: 0.02, pagoMinimo: 1000 },
      { id: "3", nombre: "Tarjeta C", saldo: 80000, tasaMensual: 0.05, pagoMinimo: 4000 },
    ];

    const ordenadas = ordenarDeudasEstrategia(deudas, "avalancha");
    expect(ordenadas[0].nombre).toBe("Tarjeta C");  // 5% mensual
    expect(ordenadas[1].nombre).toBe("Tarjeta A");  // 4% mensual
    expect(ordenadas[2].nombre).toBe("Préstamo B"); // 2% mensual
  });
});
