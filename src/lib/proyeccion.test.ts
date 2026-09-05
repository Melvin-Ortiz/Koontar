import { describe, it, expect } from "vitest";
import { proyectarFlujo, mesesFuturos, type ParametrosProyeccion } from "./proyeccion";

const BASE: ParametrosProyeccion = {
  meses: ["2026-10", "2026-11", "2026-12"],
  saldoInicial: "50000.00",
  recurrentes: [
    { mes: "2026-10", tipo: "ingreso", total: "45000.00" },
    { mes: "2026-10", tipo: "gasto", total: "18000.00" },
    { mes: "2026-11", tipo: "ingreso", total: "45000.00" },
    { mes: "2026-11", tipo: "gasto", total: "18000.00" },
    { mes: "2026-12", tipo: "ingreso", total: "45000.00" },
    { mes: "2026-12", tipo: "gasto", total: "18000.00" },
  ],
  promedioGastoVariable: "20000.00",
  mesesHistorial: 6,
};

describe("Proyección de flujo de caja (§5.12)", () => {
  it("aplica la fórmula del documento: recurrentes + promedio móvil + eventos", () => {
    const r = proyectarFlujo(BASE);
    const octubre = r.meses[0];

    expect(octubre.ingresosTotal).toBe("45000.00");
    // 18.000 fijos + 20.000 de promedio variable
    expect(octubre.gastosTotal).toBe("38000.00");
    expect(octubre.flujoNeto).toBe("7000.00");
    expect(octubre.saldoProyectado).toBe("57000.00");
  });

  it("acumula el saldo mes a mes, no lo recalcula desde cero", () => {
    const r = proyectarFlujo(BASE);
    expect(r.meses.map((m) => m.saldoProyectado)).toEqual([
      "57000.00",
      "64000.00",
      "71000.00",
    ]);
  });

  /**
   * El ejemplo que el propio documento maestro pone como razón de ser del
   * módulo: "en noviembre tu flujo será negativo si no ajustas X".
   */
  it("señala el primer mes en que el saldo se pone en rojo", () => {
    const r = proyectarFlujo({
      ...BASE,
      saldoInicial: "5000.00",
      recurrentes: BASE.recurrentes.map((x) =>
        x.tipo === "ingreso" ? { ...x, total: "20000.00" } : x,
      ),
      // 20.000 entran, 38.000 salen → −18.000 al mes.
    });

    expect(r.meses[0].saldoProyectado).toBe("-13000.00");
    expect(r.primerMesEnRojo).toBe("2026-10");
  });

  it("no señala ningún mes en rojo cuando el saldo aguanta", () => {
    expect(proyectarFlujo(BASE).primerMesEnRojo).toBeNull();
  });

  it("un evento conocido mueve el mes en que cae y solo ese", () => {
    const r = proyectarFlujo({
      ...BASE,
      eventos: [
        // La regalía pascual: §5.12 la nombra como estacionalidad dominicana
        // que el sistema debe conocer.
        { mes: "2026-12", descripcion: "Regalía pascual", monto: "45000.00" },
      ],
    });

    expect(r.meses[0].flujoNeto).toBe("7000.00");
    expect(r.meses[2].flujoNeto).toBe("52000.00");
    expect(r.meses[2].eventos).toHaveLength(1);
    expect(r.meses[2].saldoProyectado).toBe("116000.00");
  });

  it("un evento negativo también resta", () => {
    const r = proyectarFlujo({
      ...BASE,
      eventos: [{ mes: "2026-11", descripcion: "Matrícula escolar", monto: "-30000.00" }],
    });
    expect(r.meses[1].flujoNeto).toBe("-23000.00");
  });

  it("un mes sin recurrentes proyecta solo el gasto variable", () => {
    const r = proyectarFlujo({ ...BASE, recurrentes: [] });
    expect(r.meses[0].ingresosTotal).toBe("0.00");
    expect(r.meses[0].gastosTotal).toBe("20000.00");
    expect(r.meses[0].flujoNeto).toBe("-20000.00");
  });

  describe("Confianza — la proyección declara lo que no sabe", () => {
    it("con poco historial ningún mes es fiable", () => {
      const r = proyectarFlujo({ ...BASE, mesesHistorial: 1 });
      expect(r.confianza).toBe("baja");
      expect(r.meses.every((m) => m.confianza === "baja")).toBe(true);
    });

    it("la confianza cae con la distancia aunque el historial sea largo", () => {
      const r = proyectarFlujo({
        ...BASE,
        mesesHistorial: 24,
        meses: [...BASE.meses, "2027-01", "2027-02", "2027-03", "2027-04", "2027-05"],
      });
      expect(r.meses[0].confianza).toBe("alta");
      expect(r.meses[4].confianza).toBe("media");
      // Más allá del sexto mes nada sostiene una confianza alta.
      expect(r.meses[7].confianza).toBe("baja");
    });

    it("la confianza de la serie es la del mes menos fiable", () => {
      const r = proyectarFlujo({ ...BASE, mesesHistorial: 24 });
      expect(r.confianza).toBe(
        r.meses.map((m) => m.confianza).includes("media") ? "media" : "alta",
      );
    });
  });

  describe("mesesFuturos", () => {
    it("empieza en el mes SIGUIENTE, no en el actual", () => {
      // El mes en curso ya tiene movimientos reales; mezclarlo con una
      // estimación daría una cifra que no es ni lo gastado ni lo previsto.
      expect(mesesFuturos("2026-09-05", 3)).toEqual([
        "2026-10",
        "2026-11",
        "2026-12",
      ]);
    });

    it("cruza el fin de año", () => {
      expect(mesesFuturos("2026-11-20", 3)).toEqual([
        "2026-12",
        "2027-01",
        "2027-02",
      ]);
    });

    it("parte de un 31 sin desbordar a un mes de más", () => {
      // `new Date(2026, 0, 31 + 1 mes)` en aritmética ingenua da el 3 de marzo.
      // Se ancla al día 1 para que eso no pueda pasar.
      expect(mesesFuturos("2026-01-31", 2)).toEqual(["2026-02", "2026-03"]);
    });
  });
});
