import { describe, it, expect } from "vitest";
import { calcularPorAsignar } from "./presupuesto-zbb";

/**
 * §5.2.1: `Ingreso − Σ asignaciones = 0`. El contador "Por asignar" es la
 * lectura de esa ecuación, y estas pruebas son sus ejemplos numéricos.
 */
describe("Contador ZBB — Por asignar (§5.2.1)", () => {
  it("llega exactamente a cero cuando cada peso tiene trabajo", () => {
    const r = calcularPorAsignar("50000.00", ["25000.00", "15000.00", "10000.00"]);
    expect(r.porAsignar).toBe("0.00");
    expect(r.estado).toBe("equilibrado");
    expect(r.porcentajeAsignado).toBe(100);
  });

  it("reporta lo que falta por repartir", () => {
    const r = calcularPorAsignar("50000.00", ["30000.00"]);
    expect(r.porAsignar).toBe("20000.00");
    expect(r.estado).toBe("sin_asignar");
    expect(r.porcentajeAsignado).toBe(60);
  });

  it("reporta la sobreasignación en negativo, sin recortarla", () => {
    const r = calcularPorAsignar("50000.00", ["40000.00", "16000.00"]);
    expect(r.porAsignar).toBe("-6000.00");
    expect(r.estado).toBe("sobreasignado");
    // 112% y no 100%: ver el desborde es justo la señal que se necesita.
    expect(r.porcentajeAsignado).toBe(112);
  });

  /**
   * LA prueba de por qué esto va en Dinero.js y no en `number`.
   *
   * Tres asignaciones de 0.10 restadas de 0.30 dan `0.09999999999999998` en
   * coma flotante. El contador nunca llegaría a cero, se quedaría en un
   * "RD$0.00" que internamente no es cero, y el usuario perseguiría un céntimo
   * que no existe.
   */
  it("cuadra a cero con decimales que la coma flotante rompería", () => {
    expect(0.3 - (0.1 + 0.1 + 0.1)).not.toBe(0); // el problema, hecho explícito

    const r = calcularPorAsignar("0.30", ["0.10", "0.10", "0.10"]);
    expect(r.porAsignar).toBe("0.00");
    expect(r.estado).toBe("equilibrado");
  });

  it("acumula veinte asignaciones sin desviarse un céntimo", () => {
    const veinte = Array.from({ length: 20 }, () => "333.33");
    const r = calcularPorAsignar("6666.60", veinte);
    expect(r.porAsignar).toBe("0.00");
    expect(r.estado).toBe("equilibrado");
  });

  it("sin asignaciones, todo el ingreso está por asignar", () => {
    const r = calcularPorAsignar("45000.00", []);
    expect(r.porAsignar).toBe("45000.00");
    expect(r.porcentajeAsignado).toBe(0);
  });

  it("sin ingreso registrado pide el ingreso en vez de decir que sobra cero", () => {
    const r = calcularPorAsignar("0.00", []);
    expect(r.porcentajeAsignado).toBe(0);
    expect(r.mensaje).toMatch(/registra el ingreso/i);
  });

  it("cada estado trae su propio mensaje mostrable", () => {
    const equilibrado = calcularPorAsignar("100.00", ["100.00"]);
    const sobra = calcularPorAsignar("100.00", ["40.00"]);
    const falta = calcularPorAsignar("100.00", ["140.00"]);

    for (const r of [equilibrado, sobra, falta]) {
      expect(r.mensaje.length).toBeGreaterThan(0);
    }
    expect(new Set([equilibrado.mensaje, sobra.mensaje, falta.mensaje]).size).toBe(3);
  });
});
