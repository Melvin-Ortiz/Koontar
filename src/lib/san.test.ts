import { describe, it, expect } from "vitest";
import {
  calcularFechaTurno,
  calcularFechaFin,
  calcularMontoPozo,
  calcularSaldoNeto,
} from "./san";
import { numericStringToDinero, dineroToNumericString } from "./money";

describe("Lógica de negocio SAN Dominicano (§5.3)", () => {
  const cuota = numericStringToDinero("2000.00", "DOP");
  const numParticipantes = 10;
  const fechaInicio = new Date("2027-01-01T00:00:00Z");

  it("calcularMontoPozo calcula cuota × participantes en Dinero.js", () => {
    const pozo = calcularMontoPozo(cuota, numParticipantes);
    expect(dineroToNumericString(pozo)).toBe("20000.00");
  });

  it("calcularFechaTurno calcula turno 1 y turno 3 correctamente", () => {
    const turno1 = calcularFechaTurno(fechaInicio, 1, "quincenal");
    expect(turno1.toISOString().slice(0, 10)).toBe("2027-01-01");

    const turno3 = calcularFechaTurno(fechaInicio, 3, "quincenal");
    // 01-01 + 2 quincenas (30 días)
    expect(turno3.toISOString().slice(0, 10)).toBe("2027-01-31");
  });

  it("calcularFechaFin calcula fin de SAN (turno 10)", () => {
    const fin = calcularFechaFin(fechaInicio, numParticipantes, "quincenal");
    // 01-01 + 9 quincenas (135 días)
    expect(fin.toISOString().slice(0, 10)).toBe("2027-05-16");
  });

  it("calcularSaldoNeto antes de cobrar (2 cuotas pagadas) da saldo negativo (activo por cobrar)", () => {
    const pozo = calcularMontoPozo(cuota, numParticipantes);
    const saldoNeto = calcularSaldoNeto(2, cuota, false, pozo);
    // Recibió 0 - Aportó 4000 = -4000
    expect(dineroToNumericString(saldoNeto)).toBe("-4000.00");
  });

  it("calcularSaldoNeto después de cobrar pozo en turno 3 (2 cuotas pagadas)", () => {
    const pozo = calcularMontoPozo(cuota, numParticipantes);
    const saldoNeto = calcularSaldoNeto(2, cuota, true, pozo);
    // Recibió 20000 - Aportó 4000 = +16000 (debe cuotas futuras)
    expect(dineroToNumericString(saldoNeto)).toBe("16000.00");
  });

  it("calcularSaldoNeto al completar todas las cuotas da saldo cero", () => {
    const pozo = calcularMontoPozo(cuota, numParticipantes);
    const saldoNeto = calcularSaldoNeto(10, cuota, true, pozo);
    // Recibió 20000 - Aportó 20000 = 0.00
    expect(dineroToNumericString(saldoNeto)).toBe("0.00");
  });
});
