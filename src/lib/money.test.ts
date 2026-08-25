import { describe, it, expect } from "vitest";
import {
  numericStringToDinero,
  parseMontoInput,
  dineroToNumericString,
  sumarMontos,
  ceroMonto,
  restarMontos,
  monedaDinero,
} from "./money";
import type { CodigoMoneda } from "./format";

describe("borde de dinero (money.ts)", () => {
  describe("numericStringToDinero & dineroToNumericString", () => {
    it("parsea strings decimales estándar de Postgres NUMERIC y los reconvierte sin perder precisión", () => {
      const d1 = numericStringToDinero("1250.50", "DOP");
      expect(dineroToNumericString(d1)).toBe("1250.50");

      const d2 = numericStringToDinero("-320.00", "DOP");
      expect(dineroToNumericString(d2)).toBe("-320.00");

      const d3 = numericStringToDinero("0.00", "USD");
      expect(dineroToNumericString(d3)).toBe("0.00");
    });

    it("lanza error si el formato del string no es un decimal válido", () => {
      expect(() => numericStringToDinero("abc", "DOP")).toThrow("Monto inválido");
      expect(() => numericStringToDinero("12.345", "DOP")).toThrow("máx 2");
    });
  });

  describe("parseMontoInput", () => {
    it("limpia formato de entrada de usuario con símbolos, espacios y comas", () => {
      const d1 = parseMontoInput("RD$ 1,250.50", "DOP");
      expect(dineroToNumericString(d1)).toBe("1250.50");

      const d2 = parseMontoInput(" $ 500 ", "USD");
      expect(dineroToNumericString(d2)).toBe("500.00");

      const d3 = parseMontoInput("-1,500.25", "DOP");
      expect(dineroToNumericString(d3)).toBe("-1500.25");
    });

    it("lanza error en input vacío", () => {
      expect(() => parseMontoInput("", "DOP")).toThrow("Monto vacío");
    });
  });

  describe("operaciones matemáticas puras", () => {
    it("suma una lista de montos de la misma moneda", () => {
      const m1 = numericStringToDinero("100.50", "DOP");
      const m2 = numericStringToDinero("200.25", "DOP");
      const m3 = numericStringToDinero("50.25", "DOP");

      const total = sumarMontos([m1, m2, m3]);
      expect(dineroToNumericString(total)).toBe("351.00");
    });

    it("resta dos montos correctamente", () => {
      const a = numericStringToDinero("1000.00", "DOP");
      const b = numericStringToDinero("350.50", "DOP");

      const dif = restarMontos(a, b);
      expect(dineroToNumericString(dif)).toBe("649.50");
    });

    it("devuelve ceroMonto en la moneda solicitada", () => {
      const cero = ceroMonto("DOP");
      expect(dineroToNumericString(cero)).toBe("0.00");
    });

    it("lanza error si sumarMontos se llama con lista vacía", () => {
      expect(() => sumarMontos([])).toThrow("al menos un monto");
    });
  });

  describe("monedaDinero", () => {
    it("devuelve objeto moneda para ISO válido y lanza en no soportado", () => {
      expect(monedaDinero("DOP")).toBeDefined();
      expect(monedaDinero("USD")).toBeDefined();
      expect(monedaDinero("EUR")).toBeDefined();
      // El cast simula lo que de verdad puede pasar en producción: un código de
      // moneda que llega de la base de datos y que TypeScript nunca vio. Se
      // castea al tipo del parámetro, no a `any`, para que siga siendo un
      // `string` y no se desactive el resto de la comprobación de tipos.
      expect(() => monedaDinero("XYZ" as CodigoMoneda)).toThrow("Moneda no soportada");
    });
  });
});
