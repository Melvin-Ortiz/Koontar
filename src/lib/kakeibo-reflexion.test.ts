import { describe, it, expect } from "vitest";
import {
  normalizarReflexion,
  reflexionParaFormulario,
  tieneReflexion,
  MAX_CARACTERES_RESPUESTA,
} from "./kakeibo-reflexion";
import { PREGUNTAS_KAKEIBO } from "./kakeibo";

describe("Checklist Kakeibo del cierre mensual", () => {
  it("guarda las cuatro respuestas del método", () => {
    expect(
      normalizarReflexion({
        tengo: "Unos 45 mil entre las dos cuentas",
        ahorrar: "10 mil, como el mes pasado",
        gastando: "Se me fue en comida fuera",
        mejorar: "Cocinar los domingos",
      }),
    ).toEqual({
      tengo: "Unos 45 mil entre las dos cuentas",
      ahorrar: "10 mil, como el mes pasado",
      gastando: "Se me fue en comida fuera",
      mejorar: "Cocinar los domingos",
    });
  });

  it("acepta contestar solo algunas: el cierre es sugerido, no forzoso", () => {
    expect(normalizarReflexion({ mejorar: "Cocinar los domingos" })).toEqual({
      mejorar: "Cocinar los domingos",
    });
  });

  /**
   * La distinción que importa. `null` es "no se contestó" y `{}` sería "se
   * contestó con cuatro respuestas vacías": la segunda haría que el histórico
   * pintara una sección de reflexión sin reflexión dentro.
   */
  it("no contestar nada es null, no un objeto vacío", () => {
    expect(normalizarReflexion({})).toBeNull();
    expect(normalizarReflexion({ tengo: "", ahorrar: "   ", gastando: "\n\t" })).toBeNull();
    expect(normalizarReflexion(null)).toBeNull();
    expect(normalizarReflexion(undefined)).toBeNull();
    expect(normalizarReflexion("una cadena")).toBeNull();
    expect(normalizarReflexion(["a", "b"])).toBeNull();
  });

  /**
   * `kakeibo_reflexion` es `jsonb` libre: sin este recorte, lo que mande el
   * navegador acaba tal cual en la fila del periodo.
   */
  it("descarta cualquier clave que no sea una de las cuatro preguntas", () => {
    expect(
      normalizarReflexion({
        tengo: "45 mil",
        estado_cierre: "abierto",
        espacio_id: "00000000-0000-0000-0000-000000000000",
        anidado: { profundo: true },
      }),
    ).toEqual({ tengo: "45 mil" });
  });

  it("ignora valores que no son texto en vez de convertirlos", () => {
    // `String(42)` daría "42" y guardaría como reflexión algo que nadie
    // escribió. Una respuesta que no es texto no es una respuesta.
    expect(normalizarReflexion({ tengo: 42, ahorrar: true, gastando: null })).toBeNull();
  });

  it("recorta los espacios de alrededor", () => {
    expect(normalizarReflexion({ tengo: "  45 mil  " })).toEqual({ tengo: "45 mil" });
  });

  it("trunca en vez de rechazar: un texto largo no debe tumbar un cierre", () => {
    const largo = "a".repeat(MAX_CARACTERES_RESPUESTA + 500);
    const res = normalizarReflexion({ mejorar: largo });
    expect(res?.mejorar).toHaveLength(MAX_CARACTERES_RESPUESTA);
  });
});

describe("De lo guardado al formulario", () => {
  it("devuelve las cuatro preguntas en orden, con lo ya contestado", () => {
    const filas = reflexionParaFormulario({ ahorrar: "10 mil" });
    expect(filas.map((f) => f.clave)).toEqual(PREGUNTAS_KAKEIBO.map((p) => p.clave));
    expect(filas.map((f) => f.respuesta)).toEqual(["", "10 mil", "", ""]);
  });

  it("las preguntas siguen siendo las del método, no las de la base", () => {
    // Si el periodo guardara una clave que ya no está en el catálogo, el
    // formulario no debe inventarse una quinta pregunta para enseñarla.
    const filas = reflexionParaFormulario({ tengo: "x", pregunta_retirada: "y" });
    expect(filas).toHaveLength(4);
  });

  it("un periodo sin reflexión da cuatro campos vacíos, no revienta", () => {
    expect(reflexionParaFormulario(null).every((f) => f.respuesta === "")).toBe(true);
  });
});

describe("tieneReflexion", () => {
  it("distingue lo contestado de lo vacío", () => {
    expect(tieneReflexion({ tengo: "45 mil" })).toBe(true);
    expect(tieneReflexion({ tengo: "   " })).toBe(false);
    expect(tieneReflexion(null)).toBe(false);
  });
});
