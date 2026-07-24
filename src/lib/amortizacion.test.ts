import { describe, it, expect } from "vitest";
import {
  calcularTEA,
  calcularTasaMensual,
  generarTablaFrances,
  generarTablaAleman,
  generarTablaAmericano,
  ordenarDeudasEstrategia,
  type DeudaEstrategia,
} from "./amortizacion";

/**
 * Fixtures exactos del documento maestro (§5.4.2, §5.4.3, §5.4.4):
 * - TNA 24% con capitalización mensual -> i = 2% -> TEA = 26.82%
 * - Préstamo P = 100,000, i = 0.02, n = 12 -> Cuota = 9,455.96
 */
describe("Amortización de Deudas y Créditos (§5.4)", () => {
  it("calcula la TEA exacta dada una TNA nominal del 24% con capitalización mensual (§5.4.2)", () => {
    const tea = calcularTEA(24, "nominal", "mensual");
    // (1 + 0.24/12)^12 - 1 = 0.26824179...
    expect(tea).toBeCloseTo(0.26824, 4);
  });

  it("una tasa efectiva ya es la TEA, sin recapitalizar", () => {
    expect(calcularTEA(26.82, "efectiva", "mensual")).toBeCloseTo(0.2682, 4);
  });

  it("la tasa mensual equivalente de TNA 24% mensual es 2% (§5.4.2)", () => {
    expect(calcularTasaMensual(24, "nominal", "mensual")).toBeCloseTo(0.02, 4);
  });

  it("genera la cuota fija mensual del método francés según el ejemplo del spec (§5.4.3)", () => {
    const tabla = generarTablaFrances("100000", 24, "nominal", "mensual", 12, "DOP");
    expect(tabla.filas).toHaveLength(12);
    expect(tabla.filas[0].cuota).toBe("9455.96");
  });

  it("desglosa el primer período de amortización correctamente (§5.4.3)", () => {
    const tabla = generarTablaFrances("100000", 24, "nominal", "mensual", 12, "DOP");
    const p1 = tabla.filas[0];
    expect(p1.interes).toBe("2000.00"); // 100,000 * 0.02
    expect(p1.capital).toBe("7455.96"); // 9455.96 - 2000
    expect(p1.saldo).toBe("92544.04");
  });

  it("la tabla francesa cuadra exacto: suma de capital = principal, saldo final = 0", () => {
    const tabla = generarTablaFrances("100000", 24, "nominal", "mensual", 12, "DOP");
    const sumaCapital = tabla.filas.reduce((acc, f) => acc + Number(f.capital), 0);
    expect(sumaCapital.toFixed(2)).toBe("100000.00");
    expect(tabla.filas[tabla.filas.length - 1].saldo).toBe("0.00");
  });

  it("la tabla francesa con plazos y tasas no exactas también cuadra exacto (caso adverso a redondeo)", () => {
    const tabla = generarTablaFrances("733333.33", 17.9, "nominal", "mensual", 37, "DOP");
    const sumaCapital = tabla.filas.reduce((acc, f) => acc + Number(f.capital), 0);
    expect(sumaCapital.toFixed(2)).toBe("733333.33");
    expect(tabla.filas[tabla.filas.length - 1].saldo).toBe("0.00");
  });

  it("préstamo sin interés (0%) reparte el principal en cuotas iguales sin residuo", () => {
    const tabla = generarTablaFrances("1000", 0, "nominal", "mensual", 3, "DOP");
    const sumaCapital = tabla.filas.reduce((acc, f) => acc + Number(f.capital), 0);
    expect(sumaCapital.toFixed(2)).toBe("1000.00");
    expect(tabla.filas.every((f) => f.interes === "0.00")).toBe(true);
  });

  it("sistema alemán: capital constante, cuota decreciente, cuadra exacto (§5.4.3)", () => {
    const tabla = generarTablaAleman("120000", 24, "nominal", "mensual", 12, "DOP");
    expect(tabla.filas).toHaveLength(12);
    // Capital fijo = 120000/12 = 10000 en cada cuota salvo redondeo de la última.
    expect(tabla.filas[0].capital).toBe("10000.00");
    expect(tabla.filas[1].capital).toBe("10000.00");
    // La cuota decrece porque el interés se cobra sobre un saldo cada vez menor.
    expect(Number(tabla.filas[0].cuota)).toBeGreaterThan(Number(tabla.filas[11].cuota));
    const sumaCapital = tabla.filas.reduce((acc, f) => acc + Number(f.capital), 0);
    expect(sumaCapital.toFixed(2)).toBe("120000.00");
    expect(tabla.filas[tabla.filas.length - 1].saldo).toBe("0.00");
  });

  it("sistema americano: solo interés hasta la última cuota, que liquida todo el capital (§5.4.3)", () => {
    const tabla = generarTablaAmericano("50000", 12, "nominal", "mensual", 6, "DOP");
    expect(tabla.filas).toHaveLength(6);
    for (const fila of tabla.filas.slice(0, 5)) {
      expect(fila.capital).toBe("0.00");
      expect(fila.saldo).toBe("50000.00");
    }
    const ultima = tabla.filas[5];
    expect(ultima.capital).toBe("50000.00");
    expect(ultima.saldo).toBe("0.00");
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
