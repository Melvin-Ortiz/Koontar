import { describe, it, expect } from "vitest";
import { simularEstrategia, compararEstrategias, type DeudaSimulacion } from "./simulador-deudas";

describe("simularEstrategia", () => {
  it("sin deudas devuelve un resultado trivial", () => {
    const r = simularEstrategia([], "0.00", [], "DOP", "manual");
    expect(r).toEqual({
      estrategia: "manual",
      deudas: [],
      mesesHastaLibertad: 0,
      interesTotalGeneral: "0.00",
      convergio: true,
    });
  });

  it("una sola deuda con interés -- fixture calculado a mano (12 meses, interés total 127.04)", () => {
    const deudas: DeudaSimulacion[] = [
      { id: "d1", nombre: "Préstamo", saldo: "1000.00", tasaMensual: 0.02, pagoMinimo: "100.00" },
    ];
    const r = simularEstrategia(deudas, "0.00", ["d1"], "DOP", "manual");

    expect(r.convergio).toBe(true);
    expect(r.mesesHastaLibertad).toBe(12);
    expect(r.deudas).toHaveLength(1);
    expect(r.deudas[0].mesesHastaLiquidar).toBe(12);
    expect(r.deudas[0].interesTotalPagado).toBe("127.04");
    expect(r.interesTotalGeneral).toBe("127.04");
  });

  it("sin interés (tasaMensual=0), el saldo se liquida en saldo/pagoMinimo meses exactos", () => {
    const deudas: DeudaSimulacion[] = [
      { id: "d1", nombre: "Deuda sin interés", saldo: "1000.00", tasaMensual: 0, pagoMinimo: "100.00" },
    ];
    const r = simularEstrategia(deudas, "0.00", ["d1"], "DOP", "manual");
    expect(r.mesesHastaLibertad).toBe(10);
    expect(r.interesTotalGeneral).toBe("0.00");
  });

  it("el extra mensual acelera la liquidación de la deuda objetivo (primera del orden)", () => {
    const deudas: DeudaSimulacion[] = [
      { id: "d1", nombre: "Deuda", saldo: "1000.00", tasaMensual: 0, pagoMinimo: "100.00" },
    ];
    const sinExtra = simularEstrategia(deudas, "0.00", ["d1"], "DOP", "manual");
    const conExtra = simularEstrategia(deudas, "400.00", ["d1"], "DOP", "manual");
    expect(conExtra.mesesHastaLibertad).toBeLessThan(sinExtra.mesesHastaLibertad);
    expect(conExtra.mesesHastaLibertad).toBe(2); // 500/mes -> 1000/500 = 2 meses
  });

  it("el excedente se libera hacia la siguiente deuda del orden tras liquidar la primera (efecto bola de nieve)", () => {
    const deudas: DeudaSimulacion[] = [
      { id: "chica", nombre: "Deuda chica", saldo: "200.00", tasaMensual: 0, pagoMinimo: "100.00" },
      { id: "grande", nombre: "Deuda grande", saldo: "2000.00", tasaMensual: 0, pagoMinimo: "50.00" },
    ];
    // Orden bola de nieve: "chica" primero. Mes 1-2: chica recibe 100+300=400 -> liquida en menos de 1 mes lógico (saldo 200 < pago 400).
    const r = simularEstrategia(deudas, "300.00", ["chica", "grande"], "DOP", "bola_de_nieve");
    const chica = r.deudas.find((d) => d.id === "chica")!;
    const grande = r.deudas.find((d) => d.id === "grande")!;
    expect(chica.mesesHastaLiquidar).toBe(1); // 100 (mínimo) + 300 (extra) = 400 >= 200
    // Desde el mes 2, "grande" recibe su mínimo (50) + el extra (300) + el mínimo liberado de "chica" (100) = 450/mes.
    // 2000 / 450 ≈ 4.44 -> termina en el mes 1 (nada, sigue con mínimo) + hasta el mes 6 en total.
    expect(grande.mesesHastaLiquidar).toBeGreaterThan(1);
    expect(r.mesesHastaLibertad).toBe(grande.mesesHastaLiquidar);
  });

  it("no converge si el mínimo no cubre el interés generado -- devuelve convergio=false", () => {
    const deudas: DeudaSimulacion[] = [
      { id: "d1", nombre: "Deuda impagable", saldo: "1000.00", tasaMensual: 0.5, pagoMinimo: "10.00" },
    ];
    const r = simularEstrategia(deudas, "0.00", ["d1"], "DOP", "manual");
    expect(r.convergio).toBe(false);
  });
});

describe("compararEstrategias", () => {
  const deudas: DeudaSimulacion[] = [
    { id: "baja-tasa", nombre: "Tasa baja", saldo: "500.00", tasaMensual: 0.01, pagoMinimo: "50.00" },
    { id: "alta-tasa", nombre: "Tasa alta", saldo: "1500.00", tasaMensual: 0.03, pagoMinimo: "50.00" },
  ];

  it("avalancha nunca paga más interés total que bola de nieve (propiedad matemática de la estrategia)", () => {
    const { bolaDeNieve, avalancha } = compararEstrategias(deudas, "200.00", "DOP");
    expect(avalancha.convergio).toBe(true);
    expect(bolaDeNieve.convergio).toBe(true);
    expect(Number(avalancha.interesTotalGeneral)).toBeLessThanOrEqual(Number(bolaDeNieve.interesTotalGeneral));
  });

  it("manual es null si el orden dado no cubre exactamente todas las deudas", () => {
    const { manual } = compararEstrategias(deudas, "200.00", "DOP", ["baja-tasa"]);
    expect(manual).toBeNull();
  });

  it("manual se calcula cuando el orden cubre exactamente todas las deudas", () => {
    const { manual } = compararEstrategias(deudas, "200.00", "DOP", ["alta-tasa", "baja-tasa"]);
    expect(manual).not.toBeNull();
    expect(manual!.estrategia).toBe("manual");
  });
});
