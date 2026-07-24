import { describe, it, expect } from "vitest";
import { puedeEditarseTipo, construirCuentasPorTipo } from "./movimiento-edicion";
import { estaEnPeriodoCerrado } from "./cierre";

describe("Edición y anulación de movimientos (§5.1.2, §5.19)", () => {
  describe("puedeEditarseTipo", () => {
    it("permite editar ingreso, gasto, transferencia_interna y ajuste", () => {
      expect(puedeEditarseTipo("ingreso")).toBe(true);
      expect(puedeEditarseTipo("gasto")).toBe(true);
      expect(puedeEditarseTipo("transferencia_interna")).toBe(true);
      expect(puedeEditarseTipo("ajuste")).toBe(true);
    });

    it("bloquea la edición de pago_deuda -- solo se puede anular", () => {
      expect(puedeEditarseTipo("pago_deuda")).toBe(false);
    });
  });

  describe("construirCuentasPorTipo -- respeta chk_movimientos_gasto_medio_pago y similares", () => {
    it("ingreso: solo cuenta_destino_id, origen y tarjeta van null", () => {
      const r = construirCuentasPorTipo("ingreso", { cuentaDestinoId: "cta-1" });
      expect(r).toEqual({ cuenta_origen_id: null, cuenta_destino_id: "cta-1", tarjeta_id: null });
    });

    it("gasto pagado con cuenta: cuenta_origen_id poblado, tarjeta_id null", () => {
      const r = construirCuentasPorTipo("gasto", { cuentaOrigenId: "cta-1" });
      expect(r).toEqual({ cuenta_origen_id: "cta-1", cuenta_destino_id: null, tarjeta_id: null });
    });

    it("gasto pagado con tarjeta: tarjeta_id poblado, cuenta_origen_id null", () => {
      const r = construirCuentasPorTipo("gasto", { tarjetaId: "tar-1" });
      expect(r).toEqual({ cuenta_origen_id: null, cuenta_destino_id: null, tarjeta_id: "tar-1" });
    });

    it("editar un gasto de 'con cuenta' a 'con tarjeta' anula explícitamente cuenta_origen_id (no lo deja huérfano)", () => {
      // Simula el estado nuevo del formulario tras el toggle "pagado con tarjeta":
      // el caller ya no manda cuentaOrigenId, solo tarjetaId.
      const r = construirCuentasPorTipo("gasto", { tarjetaId: "tar-1" });
      expect(r.cuenta_origen_id).toBeNull();
    });

    it("editar un gasto de 'con tarjeta' a 'con cuenta' anula explícitamente tarjeta_id", () => {
      const r = construirCuentasPorTipo("gasto", { cuentaOrigenId: "cta-1" });
      expect(r.tarjeta_id).toBeNull();
    });

    it("transferencia_interna: origen y destino poblados, tarjeta_id siempre null", () => {
      const r = construirCuentasPorTipo("transferencia_interna", { cuentaOrigenId: "cta-1", cuentaDestinoId: "cta-2" });
      expect(r).toEqual({ cuenta_origen_id: "cta-1", cuenta_destino_id: "cta-2", tarjeta_id: null });
    });

    it("ajuste: solo cuenta_origen_id poblado", () => {
      const r = construirCuentasPorTipo("ajuste", { cuentaOrigenId: "cta-1" });
      expect(r).toEqual({ cuenta_origen_id: "cta-1", cuenta_destino_id: null, tarjeta_id: null });
    });

    it("lanza para un tipo no editable (pago_deuda) en vez de devolver columnas incorrectas en silencio", () => {
      expect(() => construirCuentasPorTipo("pago_deuda", {})).toThrow();
    });
  });

  describe("estaEnPeriodoCerrado -- comparte la misma verdad que bloquea el cierre y ahora también la edición", () => {
    const periodos = [{ fechaInicio: "2026-06-01", fechaFin: "2026-06-30" }];

    it("un movimiento con fecha dentro del rango cerrado está bloqueado", () => {
      expect(estaEnPeriodoCerrado("2026-06-15T10:00:00Z", periodos)).toBe(true);
    });

    it("los bordes del rango (primer y último día) cuentan como cerrados", () => {
      expect(estaEnPeriodoCerrado("2026-06-01T00:00:00Z", periodos)).toBe(true);
      expect(estaEnPeriodoCerrado("2026-06-30T23:59:59Z", periodos)).toBe(true);
    });

    it("un movimiento fuera del rango no está bloqueado", () => {
      expect(estaEnPeriodoCerrado("2026-07-01T00:00:00Z", periodos)).toBe(false);
      expect(estaEnPeriodoCerrado("2026-05-31T23:59:59Z", periodos)).toBe(false);
    });

    it("sin periodos cerrados, nada está bloqueado", () => {
      expect(estaEnPeriodoCerrado("2026-06-15T10:00:00Z", [])).toBe(false);
    });
  });
});
