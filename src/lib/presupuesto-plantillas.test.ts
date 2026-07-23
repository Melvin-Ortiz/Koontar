import { describe, it, expect } from "vitest";
import { numericStringToDinero, dineroToNumericString, sumarMontos } from "./money";
import {
  repartirMacroCategoria,
  fondearMetasPorPrioridad,
  generarBorrador,
  type CategoriaConHistorial,
  type MetaFondeable,
} from "./presupuesto-plantillas";

const d = (s: string) => numericStringToDinero(s, "DOP");
const cat = (categoriaId: string, nombre: string, historico: string): CategoriaConHistorial => ({
  categoriaId,
  nombre,
  totalGastoHistorico: d(historico),
});

describe("motor de reparto de plantillas porcentuales (presupuesto-plantillas.ts)", () => {
  describe("repartirMacroCategoria", () => {
    it("reparte proporcional al historico cuando todas las categorias tienen historial", () => {
      const categorias = [
        cat("c1", "Supermercado", "6000.00"),
        cat("c2", "Transporte", "3000.00"),
        cat("c3", "Vivienda", "1000.00"),
      ];
      const r = repartirMacroCategoria(d("10000.00"), "DOP", categorias, "necesidad", "Necesidad");

      expect(r.advertencia).toBeNull();
      expect(dineroToNumericString(r.excedenteSinAsignar)).toBe("0.00");
      expect(r.lineas).toHaveLength(3);

      const porId = Object.fromEntries(r.lineas.map((l) => [l.categoriaId, l]));
      // 6000/10000, 3000/10000, 1000/10000 de 10000 -> 6000/3000/1000 exacto
      expect(dineroToNumericString(porId.c1.monto)).toBe("6000.00");
      expect(dineroToNumericString(porId.c2.monto)).toBe("3000.00");
      expect(dineroToNumericString(porId.c3.monto)).toBe("1000.00");
      expect(porId.c1.tieneHistorial).toBe(true);

      // La suma de las lineas cuadra exacto con el monto del macro-grupo.
      const total = sumarMontos(r.lineas.map((l) => l.monto));
      expect(dineroToNumericString(total)).toBe("10000.00");
    });

    it("reparte con mezcla de categorias con y sin historial: las sin historial nunca quedan en 0", () => {
      const categorias = [
        cat("c1", "Supermercado", "3000.00"),
        cat("c2", "Transporte", "1000.00"),
        cat("c3", "Suscripciones nueva", "0.00"), // sin historial
        cat("c4", "Mascotas nueva", "0.00"), // sin historial
      ];
      const r = repartirMacroCategoria(d("8000.00"), "DOP", categorias, "necesidad", "Necesidad");

      expect(r.lineas).toHaveLength(4);
      const porId = Object.fromEntries(r.lineas.map((l) => [l.categoriaId, l]));

      // 2 de 4 categorias no tienen historial -> su pool es 8000 * 2/4 = 4000,
      // repartido a partes iguales entre c3 y c4 (2000 cada una).
      expect(porId.c3.tieneHistorial).toBe(false);
      expect(porId.c4.tieneHistorial).toBe(false);
      expect(dineroToNumericString(porId.c3.monto)).toBe("2000.00");
      expect(dineroToNumericString(porId.c4.monto)).toBe("2000.00");

      // El otro pool (8000 * 2/4 = 4000) se reparte proporcional entre c1/c2 (3:1).
      expect(porId.c1.tieneHistorial).toBe(true);
      expect(dineroToNumericString(porId.c1.monto)).toBe("3000.00");
      expect(dineroToNumericString(porId.c2.monto)).toBe("1000.00");

      const total = sumarMontos(r.lineas.map((l) => l.monto));
      expect(dineroToNumericString(total)).toBe("8000.00");
    });

    it("cuando ninguna categoria tiene historial, reparte todo a partes iguales sin dividir por cero", () => {
      const categorias = [cat("c1", "A", "0.00"), cat("c2", "B", "0.00"), cat("c3", "C", "0.00")];
      const r = repartirMacroCategoria(d("100.00"), "DOP", categorias, "deseo", "Deseo");

      const total = sumarMontos(r.lineas.map((l) => l.monto));
      expect(dineroToNumericString(total)).toBe("100.00");
      expect(r.lineas.every((l) => !l.tieneHistorial)).toBe(true);
    });

    it("macro-grupo sin ninguna categoria mapeada: todo el monto va a excedente con advertencia", () => {
      const r = repartirMacroCategoria(d("5000.00"), "DOP", [], "deseo", "Deseo");

      expect(r.lineas).toHaveLength(0);
      expect(dineroToNumericString(r.excedenteSinAsignar)).toBe("5000.00");
      expect(r.advertencia).toContain("Deseo");
    });

    it("cuadra exacto en centavos con montos que no dividen exacto (33333.34 entre 3 categorias)", () => {
      const categorias = [cat("c1", "A", "100.00"), cat("c2", "B", "100.00"), cat("c3", "C", "100.00")];
      const r = repartirMacroCategoria(d("33333.34"), "DOP", categorias, "necesidad", "Necesidad");

      const total = sumarMontos(r.lineas.map((l) => l.monto));
      expect(dineroToNumericString(total)).toBe("33333.34");
      // El centavo sobrante debe caer en una sola categoria, nunca perderse.
      const montos = r.lineas.map((l) => l.monto.toJSON().amount).sort((a, b) => a - b);
      expect(montos).toEqual([1111111, 1111111, 1111111 + 1]);
    });
  });

  describe("fondearMetasPorPrioridad", () => {
    it("fondea varias metas en orden de prioridad hasta agotar el monto disponible", () => {
      const metas: MetaFondeable[] = [
        { metaId: "m1", nombre: "Fondo emergencia", prioridad: 1, faltante: d("10000.00"), cuotaSugerida: d("2000.00") },
        { metaId: "m2", nombre: "Viaje", prioridad: 2, faltante: d("5000.00"), cuotaSugerida: d("1000.00") },
        { metaId: "m3", nombre: "Laptop", prioridad: 3, faltante: d("3000.00"), cuotaSugerida: d("500.00") },
      ];
      // Alcanza para las 3 cuotas (2000+1000+500=3500) y sobran 500.
      const r = fondearMetasPorPrioridad(d("4000.00"), "DOP", metas);

      const porId = Object.fromEntries(r.fondeos.map((f) => [f.metaId, f]));
      expect(dineroToNumericString(porId.m1.monto)).toBe("2000.00");
      expect(dineroToNumericString(porId.m2.monto)).toBe("1000.00");
      expect(dineroToNumericString(porId.m3.monto)).toBe("500.00");
      expect(dineroToNumericString(r.excedenteSinAsignar)).toBe("500.00");
    });

    it("cuando no alcanza para completar la primera meta, le da lo que hay y las siguientes reciben 0", () => {
      const metas: MetaFondeable[] = [
        { metaId: "m1", nombre: "Fondo emergencia", prioridad: 1, faltante: d("10000.00"), cuotaSugerida: d("2000.00") },
        { metaId: "m2", nombre: "Viaje", prioridad: 2, faltante: d("5000.00"), cuotaSugerida: d("1000.00") },
      ];
      const r = fondearMetasPorPrioridad(d("800.00"), "DOP", metas);

      const porId = Object.fromEntries(r.fondeos.map((f) => [f.metaId, f]));
      expect(dineroToNumericString(porId.m1.monto)).toBe("800.00");
      expect(dineroToNumericString(porId.m2.monto)).toBe("0.00");
      expect(dineroToNumericString(r.excedenteSinAsignar)).toBe("0.00");
    });

    it("nunca sobre-fondea una meta mas alla de lo que le falta para completarse", () => {
      const metas: MetaFondeable[] = [
        { metaId: "m1", nombre: "Casi lista", prioridad: 1, faltante: d("200.00"), cuotaSugerida: d("2000.00") },
        { metaId: "m2", nombre: "Siguiente", prioridad: 2, faltante: d("5000.00"), cuotaSugerida: d("1000.00") },
      ];
      const r = fondearMetasPorPrioridad(d("3000.00"), "DOP", metas);

      const porId = Object.fromEntries(r.fondeos.map((f) => [f.metaId, f]));
      // m1 solo recibe los 200 que le faltan, no los 2000 de su cuota sugerida.
      expect(dineroToNumericString(porId.m1.monto)).toBe("200.00");
      expect(dineroToNumericString(porId.m2.monto)).toBe("1000.00");
      expect(dineroToNumericString(r.excedenteSinAsignar)).toBe("1800.00");
    });

    it("sin metas activas, el 100% del monto queda como excedente sin asignar", () => {
      const r = fondearMetasPorPrioridad(d("5000.00"), "DOP", []);
      expect(r.fondeos).toHaveLength(0);
      expect(dineroToNumericString(r.excedenteSinAsignar)).toBe("5000.00");
    });
  });

  describe("generarBorrador (integracion 50/30/20)", () => {
    it("reparte el ingreso del periodo en los 3 macro-grupos y cuadra exacto", () => {
      const borrador = generarBorrador(
        d("30000.00"),
        "DOP",
        { necesidad: 50, deseo: 30, ahorro_deuda: 20 },
        [cat("c1", "Supermercado", "1500.00"), cat("c2", "Vivienda", "1500.00")],
        [cat("c3", "Entretenimiento", "0.00")],
        [{ metaId: "m1", nombre: "Fondo emergencia", prioridad: 1, faltante: d("100000.00"), cuotaSugerida: null }],
      );

      expect(dineroToNumericString(borrador.montoNecesidad)).toBe("15000.00");
      expect(dineroToNumericString(borrador.montoDeseo)).toBe("9000.00");
      expect(dineroToNumericString(borrador.montoAhorroDeuda)).toBe("6000.00");

      // Sin cuota sugerida y con mucho faltante -> la meta absorbe todo el 20%.
      expect(borrador.fondeos[0].monto.toJSON().amount).toBe(600000);
      expect(dineroToNumericString(borrador.excedenteSinAsignar)).toBe("0.00");
      expect(borrador.advertencias).toHaveLength(0);

      const totalLineas = sumarMontos(borrador.lineas.map((l) => l.monto));
      const totalFondeos = sumarMontos(borrador.fondeos.map((f) => f.monto));
      const granTotal = sumarMontos([totalLineas, totalFondeos, borrador.excedenteSinAsignar]);
      expect(dineroToNumericString(granTotal)).toBe("30000.00");
    });

    it("advierte cuando sobra dinero de ahorro/deuda sin ninguna meta activa", () => {
      const borrador = generarBorrador(
        d("10000.00"),
        "DOP",
        { necesidad: 50, deseo: 30, ahorro_deuda: 20 },
        [cat("c1", "Supermercado", "100.00")],
        [cat("c2", "Ocio", "100.00")],
        [],
      );

      expect(dineroToNumericString(borrador.excedenteSinAsignar)).toBe("2000.00");
      expect(borrador.advertencias.some((a) => a.includes("ahorro/deuda"))).toBe(true);
    });
  });
});
