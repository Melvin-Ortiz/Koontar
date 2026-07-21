import { describe, it, expect } from "vitest";
import { calcularSnapshotCierre, construirSerieHistorica } from "./cierre";
import { numericStringToDinero } from "./money";

describe("Lógica de Cierre Mensual (§5.19)", () => {
  const patrimonio = numericStringToDinero("412500.00", "DOP");
  const activos = numericStringToDinero("500000.00", "DOP");
  const pasivos = numericStringToDinero("87500.00", "DOP");
  const ingresos = numericStringToDinero("85000.00", "DOP");
  const gastos = numericStringToDinero("62300.00", "DOP");

  it("calcularSnapshotCierre genera los valores inmutables en string sin float", () => {
    const res = calcularSnapshotCierre({
      patrimonioNeto: patrimonio,
      activosTotal: activos,
      pasivosTotal: pasivos,
      ingresosMes: ingresos,
      gastosMes: gastos,
      scoreSalud: 74,
    });

    expect(res.flujoNetoMes).toBe("22700.00");
    expect(res.patrimonioNeto).toBe("412500.00");
    expect(res.scoreSalud).toBe(74);
  });

  it("construirSerieHistorica combina cierres pasados con el mes actual", () => {
    const pasados = [
      { anio: 2026, mes: 5, neto: 380000 },
      { anio: 2026, mes: 6, neto: 395000 },
    ];
    const actual = { anio: 2026, mes: 7, neto: 412500 };

    const serie = construirSerieHistorica(pasados, actual);
    expect(serie).toHaveLength(3);
    expect(serie[2].neto).toBe(412500);
  });
});
