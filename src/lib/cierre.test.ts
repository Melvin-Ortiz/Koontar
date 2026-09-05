import { describe, it, expect } from "vitest";
import {
  periodoMensual,
  validarPeriodoCierre,
  decidirEjecucionCierre,
  calcularSnapshotCierre,
  calcularKpisCierre,
  construirSerieHistorica,
} from "./cierre";
import { numericStringToDinero } from "./money";

describe("Lógica de Cierre Mensual (§5.19)", () => {
  describe("periodoMensual", () => {
    it("calcula el primer y último día del mes, incluyendo febrero bisiesto", () => {
      expect(periodoMensual(2026, 7)).toEqual({ fechaInicio: "2026-07-01", fechaFin: "2026-07-31" });
      expect(periodoMensual(2026, 2)).toEqual({ fechaInicio: "2026-02-01", fechaFin: "2026-02-28" });
      expect(periodoMensual(2028, 2)).toEqual({ fechaInicio: "2028-02-01", fechaFin: "2028-02-29" }); // bisiesto
    });
  });

  describe("validarPeriodoCierre — no se puede cerrar el mes en curso ni un mes futuro", () => {
    const hoy = new Date("2026-07-23T12:00:00Z");

    it("rechaza el mes en curso (aún no terminó)", () => {
      const res = validarPeriodoCierre(2026, 7, hoy);
      expect(res.valido).toBe(false);
    });

    it("rechaza un mes futuro", () => {
      const res = validarPeriodoCierre(2026, 8, hoy);
      expect(res.valido).toBe(false);
    });

    it("acepta un mes ya completado", () => {
      const res = validarPeriodoCierre(2026, 6, hoy);
      expect(res.valido).toBe(true);
    });

    it("rechaza un mes inválido", () => {
      expect(validarPeriodoCierre(2026, 13, hoy).valido).toBe(false);
      expect(validarPeriodoCierre(2026, 0, hoy).valido).toBe(false);
    });
  });

  describe("decidirEjecucionCierre — idempotencia", () => {
    it("permite ejecutar si no existe periodo previo", () => {
      expect(decidirEjecucionCierre(null).puedeEjecutar).toBe(true);
    });

    it("permite ejecutar si el periodo existe pero sigue abierto (reapertura)", () => {
      expect(decidirEjecucionCierre({ estadoCierre: "abierto" }).puedeEjecutar).toBe(true);
    });

    it("rechaza con un mensaje claro si el periodo ya está cerrado", () => {
      const res = decidirEjecucionCierre({ estadoCierre: "cerrado" });
      expect(res.puedeEjecutar).toBe(false);
      expect(res.motivo).toBeTruthy();
    });
  });

  describe("calcularSnapshotCierre", () => {
    const patrimonio = numericStringToDinero("412500.00", "DOP");
    const activos = numericStringToDinero("500000.00", "DOP");
    const pasivos = numericStringToDinero("87500.00", "DOP");
    const ingresos = numericStringToDinero("85000.00", "DOP");
    const gastos = numericStringToDinero("62300.00", "DOP");

    it("genera los valores inmutables en string sin float", () => {
      const res = calcularSnapshotCierre({
        patrimonioNeto: patrimonio,
        activosTotal: activos,
        pasivosTotal: pasivos,
        ingresosMes: ingresos,
        gastosMes: gastos,
      });

      expect(res.flujoNetoMes).toBe("22700.00");
      expect(res.patrimonioNeto).toBe("412500.00");
      expect(res.activosTotal).toBe("500000.00");
      expect(res.pasivosTotal).toBe("87500.00");
    });
  });

  describe("calcularKpisCierre — reutiliza lib/kpi.ts, sin lógica de cálculo paralela", () => {
    it("calcula los 6 KPIs con los mismos umbrales que el dashboard en vivo", () => {
      const kpis = calcularKpisCierre({
        flujoNetoMes: numericStringToDinero("22700.00", "DOP"),
        patrimonioNeto: numericStringToDinero("412500.00", "DOP"),
        ingresosMes: "85000.00",
        gastosMes: "62300.00",
        cuotasMensuales: "17000.00", // 20% de 85000 → DTI verde
        fondoEmergenciaDisponible: "373800.00", // 6 meses de 62300 → verde
        gastoMensualBase: "62300.00",
        scoreInputs: {
          ingresosMes: "85000.00",
          gastosMes: "62300.00",
          flujoMes: "22700.00",
          hormigaMes: "1000.00",
          totalDeuda: "17000.00",
          saldoTotalCuentas: "373800.00",
        },
      });

      const porCodigo = Object.fromEntries(kpis.map((k) => [k.kpiCodigo, k]));

      expect(porCodigo.balance_mes.valor).toBe("22700.00");
      expect(porCodigo.balance_mes.semaforo).toBe("verde");

      expect(porCodigo.patrimonio_neto.valor).toBe("412500.00");
      expect(porCodigo.patrimonio_neto.semaforo).toBeNull();

      expect(porCodigo.tasa_ahorro.valor).toBe("26.71");
      expect(porCodigo.tasa_ahorro.semaforo).toBe("verde");

      expect(porCodigo.dti.valor).toBe("20");
      expect(porCodigo.dti.semaforo).toBe("verde");

      expect(porCodigo.cobertura_fondo_emergencia.valor).toBe("6");
      expect(porCodigo.cobertura_fondo_emergencia.semaforo).toBe("verde");

      expect(Number(porCodigo.score_salud.valor)).toBeGreaterThanOrEqual(80);
      expect(porCodigo.score_salud.semaforo).toBe("verde");
    });

    it("marca balance_mes en rojo cuando el flujo neto del mes es negativo", () => {
      const kpis = calcularKpisCierre({
        flujoNetoMes: numericStringToDinero("-5000.00", "DOP"),
        patrimonioNeto: numericStringToDinero("100000.00", "DOP"),
        ingresosMes: "30000.00",
        gastosMes: "35000.00",
        cuotasMensuales: "0.00",
        fondoEmergenciaDisponible: "0.00",
        gastoMensualBase: "35000.00",
        scoreInputs: {
          ingresosMes: "30000.00",
          gastosMes: "35000.00",
          flujoMes: "-5000.00",
          hormigaMes: "0.00",
          totalDeuda: "0.00",
          saldoTotalCuentas: "5000.00",
        },
      });

      const balance = kpis.find((k) => k.kpiCodigo === "balance_mes")!;
      expect(balance.semaforo).toBe("rojo");
    });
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
