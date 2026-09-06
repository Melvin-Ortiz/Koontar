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

/**
 * Los KPIs del catálogo de §5.11 que no entraban en el cierre.
 *
 * El cierre guardaba 6 de los 14. Los demás no entraban porque —según
 * `PENDIENTES.md`— "no tienen función pura reutilizable", y en el caso de
 * `ejecucion_presupuesto` era literalmente cierto: el ratio vivía cableado
 * dentro de `calcularScoreSalud`, su único lector.
 */
describe("Catálogo completo de KPIs en el cierre (§5.11)", () => {
  const base = {
    flujoNetoMes: numericStringToDinero("5000.00", "DOP"),
    patrimonioNeto: numericStringToDinero("100000.00", "DOP"),
    ingresosMes: "50000.00",
    gastosMes: "45000.00",
    cuotasMensuales: "10000.00",
    fondoEmergenciaDisponible: "90000.00",
    gastoMensualBase: "45000.00",
    scoreInputs: {
      ingresosMes: "50000.00",
      gastosMes: "45000.00",
      flujoMes: "5000.00",
      hormigaMes: "2000.00",
      totalDeuda: "60000.00",
      saldoTotalCuentas: "120000.00",
    },
  };

  const codigos = (items: { kpiCodigo: string }[]) => items.map((i) => i.kpiCodigo);

  it("sin los insumos nuevos sigue guardando los seis de siempre", () => {
    expect(codigos(calcularKpisCierre(base))).toEqual([
      "balance_mes",
      "patrimonio_neto",
      "tasa_ahorro",
      "cobertura_fondo_emergencia",
      "dti",
      "score_salud",
    ]);
  });

  it("con los insumos, entran los KPI ★ que faltaban", () => {
    const items = calcularKpisCierre({
      ...base,
      saldosTarjetas: "20000.00",
      limitesTarjetas: "100000.00",
      presupuestadoMes: "40000.00",
      gastadoPresupuestoMes: "44000.00",
    });
    expect(codigos(items)).toContain("utilizacion_credito");
    expect(codigos(items)).toContain("ejecucion_presupuesto");

    const util = items.find((i) => i.kpiCodigo === "utilizacion_credito");
    expect(util).toEqual({ kpiCodigo: "utilizacion_credito", valor: "20", semaforo: "verde" });

    // 44000 / 40000 = 110% -> pasado del plan.
    const ejec = items.find((i) => i.kpiCodigo === "ejecucion_presupuesto");
    expect(ejec).toEqual({ kpiCodigo: "ejecucion_presupuesto", valor: "110", semaforo: "rojo" });
  });

  /**
   * La decisión que evita mentir en el gráfico histórico.
   *
   * Emitir `0.00` cuando no hay dato haría que la serie dibujara una caída a
   * cero donde solo hubo una consulta que no se hizo — y `kpi_valores_snapshot`
   * es inmutable, así que esa mentira se queda para siempre.
   */
  it("un espacio sin tarjetas NO guarda utilizacion_credito en cero", () => {
    const items = calcularKpisCierre({ ...base, saldosTarjetas: "0.00", limitesTarjetas: "0.00" });
    expect(codigos(items)).not.toContain("utilizacion_credito");
  });

  it("un espacio sin presupuesto NO guarda ejecucion_presupuesto en cero", () => {
    const items = calcularKpisCierre({
      ...base,
      presupuestadoMes: "0.00",
      gastadoPresupuestoMes: "12000.00",
    });
    expect(codigos(items)).not.toContain("ejecucion_presupuesto");
  });

  it("pero una tarjeta con saldo y sin límite declarado SÍ se guarda, y en rojo", () => {
    const items = calcularKpisCierre({
      ...base,
      saldosTarjetas: "30000.00",
      limitesTarjetas: "0.00",
    });
    expect(items.find((i) => i.kpiCodigo === "utilizacion_credito")).toEqual({
      kpiCodigo: "utilizacion_credito",
      valor: "100",
      semaforo: "rojo",
    });
  });

  it("liquidez, endeudamiento y gasto hormiga entran cuando hay con qué", () => {
    const items = calcularKpisCierre({
      ...base,
      activosTotal: "150000.00",
      pasivosTotal: "60000.00",
      saldoTotalCuentas: "120000.00",
      promedioGastosMensual: "40000.00",
      hormigaMes: "2000.00",
    });
    expect(items.find((i) => i.kpiCodigo === "liquidez")).toEqual({
      kpiCodigo: "liquidez",
      valor: "3",
      semaforo: "amarillo",
    });
    expect(items.find((i) => i.kpiCodigo === "endeudamiento_patrimonial")).toEqual({
      kpiCodigo: "endeudamiento_patrimonial",
      valor: "40",
      semaforo: "amarillo",
    });
    // Informativo: §5.11 no le da umbral, así que no se le inventa uno.
    expect(items.find((i) => i.kpiCodigo === "gasto_hormiga_mensual")).toEqual({
      kpiCodigo: "gasto_hormiga_mensual",
      valor: "2000.00",
      semaforo: null,
    });
  });
});
