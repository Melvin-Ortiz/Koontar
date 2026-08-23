import { describe, it, expect } from "vitest";
import {
  aniosEntre,
  calcularRoi,
  calcularCagr,
  calcularConcentracionPct,
  analizarCartera,
  type PosicionCartera,
} from "./inversiones";

describe("aniosEntre", () => {
  it("calcula un año completo", () => {
    expect(aniosEntre("2025-01-01", "2026-01-01")).toBeCloseTo(0.9993, 3);
  });

  it("calcula medio año", () => {
    expect(aniosEntre("2026-01-01", "2026-07-01")).toBeCloseTo(0.4956, 3);
  });

  it("devuelve negativo si las fechas van al revés", () => {
    expect(aniosEntre("2026-07-01", "2026-01-01")).toBeLessThan(0);
  });
});

describe("calcularRoi", () => {
  it("una posición que sube de 100.000 a 125.000 rinde 25%", () => {
    expect(calcularRoi(100_000, 125_000)).toBeCloseTo(25, 6);
  });

  it("una posición que baja de 100.000 a 80.000 rinde -20%", () => {
    expect(calcularRoi(100_000, 80_000)).toBeCloseTo(-20, 6);
  });

  it("sin cambio de valor el ROI es 0", () => {
    expect(calcularRoi(50_000, 50_000)).toBe(0);
  });

  it("devuelve 0 con coste 0 en vez de Infinity", () => {
    // Mostrar "∞%" en la interfaz es peor que mostrar 0.
    expect(calcularRoi(0, 10_000)).toBe(0);
    expect(Number.isFinite(calcularRoi(0, 10_000))).toBe(true);
  });
});

describe("calcularCagr", () => {
  it("duplicar el capital en 1 año es 100% anual", () => {
    expect(calcularCagr(100_000, 200_000, 1)).toBeCloseTo(100, 6);
  });

  it("duplicar el capital en 2 años es ~41,42% anual", () => {
    // √2 − 1 = 0.414213…
    expect(calcularCagr(100_000, 200_000, 2)).toBeCloseTo(41.4213, 3);
  });

  it("sin crecimiento el CAGR es 0", () => {
    expect(calcularCagr(100_000, 100_000, 3)).toBeCloseTo(0, 9);
  });

  it("una pérdida da CAGR negativo", () => {
    expect(calcularCagr(100_000, 50_000, 1)).toBeCloseTo(-50, 6);
  });

  it("devuelve null por debajo de un mes en vez de anualizar", () => {
    // Extrapolar 20 días a un año produce cifras absurdas que el usuario leería
    // como una promesa de rendimiento.
    expect(calcularCagr(100_000, 103_000, 20 / 365)).toBeNull();
  });

  it("distingue 'no creció' de 'no se sabe'", () => {
    expect(calcularCagr(100_000, 100_000, 5)).toBe(0);
    expect(calcularCagr(0, 100_000, 5)).toBeNull();
  });
});

describe("calcularConcentracionPct", () => {
  it("un solo activo está 100% concentrado", () => {
    expect(calcularConcentracionPct([100])).toBe(100);
  });

  it("una cartera vacía da 0", () => {
    expect(calcularConcentracionPct([])).toBe(0);
  });

  it("un reparto perfectamente equitativo da 0", () => {
    expect(calcularConcentracionPct([25, 25, 25, 25])).toBeCloseTo(0, 9);
  });

  it("detecta concentración aunque haya muchos activos", () => {
    // Diez posiciones, pero el 91% en una: está concentrada.
    const pesos = [91, 1, 1, 1, 1, 1, 1, 1, 1, 1];
    expect(calcularConcentracionPct(pesos)).toBeGreaterThan(80);
  });

  it("una cartera repartida puntúa bajo", () => {
    expect(calcularConcentracionPct([30, 25, 25, 20])).toBeLessThan(10);
  });
});

describe("analizarCartera", () => {
  const posiciones: PosicionCartera[] = [
    {
      activoId: "a1",
      nombre: "Certificado financiero",
      clase: "renta_fija_bancaria",
      costoTotal: 100_000,
      valorMercado: 110_000,
      fechaPrimeraCompra: "2024-08-23",
    },
    {
      activoId: "a2",
      nombre: "Fondo mutuo",
      clase: "fondos",
      costoTotal: 50_000,
      valorMercado: 40_000,
      fechaPrimeraCompra: "2025-08-23",
    },
  ];

  const resumen = analizarCartera(posiciones, "2026-08-23");

  it("suma coste y valor de mercado de toda la cartera", () => {
    expect(resumen.costoTotal).toBe(150_000);
    expect(resumen.valorMercado).toBe(150_000);
  });

  it("una ganancia y una pérdida que se compensan dan ROI 0", () => {
    expect(resumen.gananciaAbsoluta).toBe(0);
    expect(resumen.roiPct).toBeCloseTo(0, 9);
  });

  it("calcula el peso de cada posición", () => {
    expect(resumen.posiciones[0].pesoPct).toBeCloseTo(73.333, 2);
    expect(resumen.posiciones[1].pesoPct).toBeCloseTo(26.667, 2);
  });

  it("anualiza cada posición según su propia antigüedad", () => {
    // 2 años al +10% total ⇒ ~4,88% anual, no 10%.
    expect(resumen.posiciones[0].cagrPct).toBeCloseTo(4.884, 2);
    // 1 año al −20% ⇒ −20% anual.
    expect(resumen.posiciones[1].cagrPct).toBeCloseTo(-20, 1);
  });

  it("agrupa por clase de activo ordenando de mayor a menor", () => {
    expect(resumen.porClase[0].clase).toBe("renta_fija_bancaria");
    expect(resumen.porClase[0].pesoPct).toBeCloseTo(73.333, 2);
    expect(resumen.porClase).toHaveLength(2);
  });

  it("deja el CAGR en null cuando falta la fecha de compra", () => {
    const sinFecha = analizarCartera(
      [{ ...posiciones[0], fechaPrimeraCompra: null }],
      "2026-08-23",
    );
    expect(sinFecha.posiciones[0].cagrPct).toBeNull();
    // Pero el ROI sí se puede calcular sin fecha.
    expect(sinFecha.posiciones[0].roiPct).toBeCloseTo(10, 6);
  });

  it("no divide por cero con una cartera vacía", () => {
    const vacia = analizarCartera([], "2026-08-23");
    expect(vacia.valorMercado).toBe(0);
    expect(vacia.roiPct).toBe(0);
    expect(vacia.concentracionPct).toBe(0);
    expect(vacia.porClase).toEqual([]);
  });
});
