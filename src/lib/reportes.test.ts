import { describe, it, expect } from "vitest";
import {
  REPORTES,
  definicionReporte,
  rangoDesdePreset,
  rangoValido,
  agregarPorClave,
  calcularVarianza,
  mediaMovil,
  equivalenciasHormiga,
} from "./reportes";

describe("Catálogo de reportes (§5.14)", () => {
  it("declara los diez reportes de la tabla del documento", () => {
    expect(REPORTES).toHaveLength(10);
  });

  it("ningún slug se repite (la ruta [slug] resolvería el equivocado)", () => {
    expect(new Set(REPORTES.map((r) => r.slug)).size).toBe(REPORTES.length);
  });

  it("cada reporte declara la pregunta que responde", () => {
    for (const r of REPORTES) {
      expect(r.pregunta.length).toBeGreaterThan(0);
      expect(r.pregunta).toMatch(/\?$/);
    }
  });

  it("un slug desconocido no resuelve a nada", () => {
    expect(definicionReporte("flujo-mensual")).toBeDefined();
    expect(definicionReporte("../../etc/passwd")).toBeUndefined();
  });
});

describe("Rangos de fecha", () => {
  // 15 de marzo de 2026, un mes de 31 días precedido por uno de 28.
  const hoy = "2026-03-15";

  it("mes actual va del 1 al último día", () => {
    expect(rangoDesdePreset("mes-actual", hoy)).toEqual({
      desde: "2026-03-01",
      hasta: "2026-03-31",
    });
  });

  it("mes anterior respeta febrero de 28 días", () => {
    expect(rangoDesdePreset("mes-anterior", hoy)).toEqual({
      desde: "2026-02-01",
      hasta: "2026-02-28",
    });
  });

  it("febrero de un bisiesto tiene 29", () => {
    expect(rangoDesdePreset("mes-anterior", "2024-03-10").hasta).toBe(
      "2024-02-29",
    );
  });

  it("el trimestre cruza el fin de año hacia atrás", () => {
    expect(rangoDesdePreset("trimestre", "2026-01-20")).toEqual({
      desde: "2025-11-01",
      hasta: "2026-01-31",
    });
  });

  it("doce meses termina en el mes en curso", () => {
    expect(rangoDesdePreset("12-meses", hoy)).toEqual({
      desde: "2025-04-01",
      hasta: "2026-03-31",
    });
  });

  it("rechaza un rango invertido o malformado", () => {
    expect(rangoValido({ desde: "2026-03-01", hasta: "2026-03-31" })).toBe(true);
    expect(rangoValido({ desde: "2026-03-31", hasta: "2026-03-01" })).toBe(false);
    expect(rangoValido({ desde: "ayer", hasta: "2026-03-01" })).toBe(false);
  });
});

describe("agregarPorClave", () => {
  it("agrupa, suma y ordena de mayor a menor", () => {
    const { items, total } = agregarPorClave([
      { clave: "Supermercado", monto: "3000.00" },
      { clave: "Transporte", monto: "1000.00" },
      { clave: "Supermercado", monto: "2000.00" },
    ]);

    expect(total).toBe("6000.00");
    expect(items.map((i) => i.clave)).toEqual(["Supermercado", "Transporte"]);
    expect(items[0].total).toBe("5000.00");
  });

  /**
   * Con veinte categorías y porcentajes calculados en coma flotante, la suma da
   * 99 o 101 y la dona no cierra. Se calculan sobre centavos enteros.
   */
  it("los porcentajes suman 100 con muchas categorías iguales", () => {
    const filas = Array.from({ length: 20 }, (_, i) => ({ clave: `c${i}`, monto: "500.00" }));
    const { items } = agregarPorClave(filas);
    expect(items.reduce((s, i) => s + i.porcentaje, 0)).toBe(100);
  });

  it("un conjunto vacío no divide por cero", () => {
    const { items, total } = agregarPorClave([]);
    expect(items).toEqual([]);
    expect(total).toBe("0.00");
  });
});

describe("calcularVarianza", () => {
  it("calcula la diferencia y el porcentaje de cambio", () => {
    const v = calcularVarianza("12000.00", "10000.00");
    expect(v.diferencia).toBe("2000.00");
    expect(v.variacionPct).toBe(20);
  });

  it("una bajada da diferencia y porcentaje negativos", () => {
    const v = calcularVarianza("8000.00", "10000.00");
    expect(v.diferencia).toBe("-2000.00");
    expect(v.variacionPct).toBe(-20);
  });

  /**
   * Pasar de 0 a 5.000 no es "un 100% de aumento" ni "un 0%": es un cambio sin
   * base de comparación. Devolver un número ahí sería inventarse una tendencia,
   * que es justo lo que un reporte no puede hacer.
   */
  it("sin periodo anterior no inventa un porcentaje", () => {
    const v = calcularVarianza("5000.00", "0.00");
    expect(v.diferencia).toBe("5000.00");
    expect(v.variacionPct).toBeNull();
  });

  it("dos periodos iguales no varían", () => {
    expect(calcularVarianza("7500.50", "7500.50").variacionPct).toBe(0);
  });
});

describe("mediaMovil", () => {
  const serie = [
    { clave: "2026-01", monto: "1000.00" },
    { clave: "2026-02", monto: "2000.00" },
    { clave: "2026-03", monto: "3000.00" },
    { clave: "2026-04", monto: "4000.00" },
  ];

  it("no promedia hasta tener la ventana completa", () => {
    const r = mediaMovil(serie, 3);
    expect(r[0].media).toBeNull();
    expect(r[1].media).toBeNull();
    expect(r[2].media).toBe("2000.00"); // (1000+2000+3000)/3
    expect(r[3].media).toBe("3000.00"); // (2000+3000+4000)/3
  });

  it("conserva el valor original de cada punto", () => {
    expect(mediaMovil(serie, 3).map((p) => p.valor)).toEqual(serie.map((s) => s.monto));
  });

  it("una serie más corta que la ventana no promedia nada", () => {
    expect(mediaMovil(serie.slice(0, 2), 3).every((p) => p.media === null)).toBe(true);
  });
});

describe("equivalenciasHormiga", () => {
  it("traduce el total a cosas reconocibles", () => {
    // 18.000: 10 meses de internet, ~5 tanques, 3 despensas, 1.5 pasajes.
    const eq = equivalenciasHormiga("18000.00");
    expect(eq.length).toBeGreaterThan(0);
    expect(eq.find((e) => e.descripcion === "pasajes a Punta Cana")?.cantidad).toBe(1.5);
  });

  it("descarta las equivalencias que no llegan a una unidad", () => {
    // "Gastaste 0.3 tanques de gasolina" no comunica nada.
    const eq = equivalenciasHormiga("5000.00");
    expect(eq.every((e) => e.cantidad >= 1)).toBe(true);
    expect(eq.some((e) => e.descripcion === "pasajes a Punta Cana")).toBe(false);
  });

  it("con un total pequeño devuelve la referencia más barata en vez de quedarse mudo", () => {
    const eq = equivalenciasHormiga("200.00");
    expect(eq).toHaveLength(1);
    expect(eq[0].descripcion).toBe("meses de internet");
    expect(eq[0].cantidad).toBeCloseTo(0.11, 2);
  });

  it("sin gasto hormiga no hay nada que traducir", () => {
    expect(equivalenciasHormiga("0.00")).toEqual([]);
  });
});
