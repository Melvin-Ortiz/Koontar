import { describe, it, expect } from "vitest";
import { numericStringToDinero, dineroToNumericString } from "./money";
import { aplicarRollover } from "./presupuesto-rollover";

describe("aplicarRollover", () => {
  it("un sobrante (varianza negativa) se suma al límite del periodo siguiente", () => {
    // Presupuestó 5000, gastó 3000 -> varianza = 3000-5000 = -2000 (sobrante)
    const montoBase = numericStringToDinero("5000.00", "DOP");
    const varianza = numericStringToDinero("-2000.00", "DOP");
    const resultado = aplicarRollover(montoBase, varianza);
    expect(dineroToNumericString(resultado)).toBe("7000.00");
  });

  it("un exceso (varianza positiva) resta del límite del periodo siguiente", () => {
    // Presupuestó 5000, gastó 6000 -> varianza = 6000-5000 = 1000 (exceso)
    const montoBase = numericStringToDinero("5000.00", "DOP");
    const varianza = numericStringToDinero("1000.00", "DOP");
    const resultado = aplicarRollover(montoBase, varianza);
    expect(dineroToNumericString(resultado)).toBe("4000.00");
  });

  it("varianza cero deja el límite intacto", () => {
    const montoBase = numericStringToDinero("5000.00", "DOP");
    const varianza = numericStringToDinero("0.00", "DOP");
    const resultado = aplicarRollover(montoBase, varianza);
    expect(dineroToNumericString(resultado)).toBe("5000.00");
  });
});
