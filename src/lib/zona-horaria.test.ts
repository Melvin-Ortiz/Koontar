import { describe, it, expect } from "vitest";
import { limitesUtcDelRango, hoyEnZona, ZONA_POR_DEFECTO } from "./zona-horaria";

/**
 * La prueba de regresión del fallo que el proyecto ya se comió una vez en las
 * alertas y que la capa de reportes reintrodujo: tratar una fecha de calendario
 * como si fuera un instante UTC.
 */
describe("Límites UTC de un rango local", () => {
  it("marzo en RD empieza a las 04:00 UTC del día 1, no a medianoche", () => {
    const { desde } = limitesUtcDelRango("2026-03-01", "2026-03-31", ZONA_POR_DEFECTO);
    expect(desde).toBe("2026-03-01T04:00:00.000Z");
  });

  it("y termina a las 03:59 UTC del día 1 de abril", () => {
    const { hasta } = limitesUtcDelRango("2026-03-01", "2026-03-31", ZONA_POR_DEFECTO);
    expect(hasta).toBe("2026-04-01T03:59:59.999Z");
  });

  /**
   * El caso concreto que se perdía: un gasto anotado el 31 de marzo a las 21:00
   * en RD es el 1 de abril a las 01:00 en UTC. Con el límite ingenuo
   * (`2026-03-31T23:59:59Z`) quedaba FUERA del reporte de marzo, y como el
   * reporte de abril empezaba en `2026-04-01T00:00:00Z` tampoco entraba del
   * todo bien. Con estos límites cae donde el usuario lo anotó.
   */
  it("un gasto del 31 a las 21:00 locales cae dentro del mes en que se anotó", () => {
    const gasto = new Date("2026-04-01T01:00:00.000Z"); // 31 mar, 21:00 en RD
    const marzo = limitesUtcDelRango("2026-03-01", "2026-03-31", ZONA_POR_DEFECTO);

    expect(gasto >= new Date(marzo.desde)).toBe(true);
    expect(gasto <= new Date(marzo.hasta)).toBe(true);

    const abril = limitesUtcDelRango("2026-04-01", "2026-04-30", ZONA_POR_DEFECTO);
    expect(gasto >= new Date(abril.desde)).toBe(false);
  });

  it("los límites de dos meses seguidos no se solapan ni dejan hueco", () => {
    const marzo = limitesUtcDelRango("2026-03-01", "2026-03-31", ZONA_POR_DEFECTO);
    const abril = limitesUtcDelRango("2026-04-01", "2026-04-30", ZONA_POR_DEFECTO);

    const hueco = new Date(abril.desde).getTime() - new Date(marzo.hasta).getTime();
    expect(hueco).toBe(1); // exactamente el milisegundo de cierre
  });

  describe("Zonas con horario de verano", () => {
    it("Madrid en invierno va una hora por delante de UTC", () => {
      const { desde } = limitesUtcDelRango("2026-01-15", "2026-01-15", "Europe/Madrid");
      expect(desde).toBe("2026-01-14T23:00:00.000Z");
    });

    it("Madrid en verano va dos", () => {
      const { desde } = limitesUtcDelRango("2026-07-15", "2026-07-15", "Europe/Madrid");
      expect(desde).toBe("2026-07-14T22:00:00.000Z");
    });

    it("el día del cambio de hora sigue empezando a medianoche local", () => {
      // En 2026 el cambio en la UE es el 29 de marzo. Restar una constante daría
      // una hora de error; por eso el desfase se mide en cada instante.
      const { desde } = limitesUtcDelRango("2026-03-29", "2026-03-29", "Europe/Madrid");
      expect(desde).toBe("2026-03-28T23:00:00.000Z");
    });
  });

  it("rechaza una fecha imposible en vez de producir un instante inventado", () => {
    expect(() => limitesUtcDelRango("2026-13-45", "2026-13-46", ZONA_POR_DEFECTO)).toThrow();
  });
});

describe("hoyEnZona", () => {
  it("el 31 a las 21:00 en RD sigue siendo el 31, aunque UTC diga día 1", () => {
    // 2026-04-01T01:00Z = 2026-03-31 21:00 en RD.
    const instante = new Date("2026-04-01T01:00:00.000Z");
    expect(instante.getUTCDate()).toBe(1); // lo que decía el código anterior
    expect(hoyEnZona(ZONA_POR_DEFECTO, instante)).toBe("2026-03-31");
  });

  it("a media mañana coinciden las dos lecturas", () => {
    const instante = new Date("2026-03-15T15:00:00.000Z");
    expect(hoyEnZona(ZONA_POR_DEFECTO, instante)).toBe("2026-03-15");
  });

  it("devuelve siempre YYYY-MM-DD con ceros a la izquierda", () => {
    expect(hoyEnZona(ZONA_POR_DEFECTO, new Date("2026-01-05T15:00:00.000Z"))).toBe("2026-01-05");
  });
});
