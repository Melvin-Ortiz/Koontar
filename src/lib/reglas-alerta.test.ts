import { describe, it, expect } from "vitest";
import {
  normalizarParametros,
  normalizarCanales,
  valoresParaFormulario,
  leerEsquema,
  esEditable,
  type EsquemaParametros,
} from "./reglas-alerta";

/**
 * Fixtures copiados literalmente de `20260905002000_catalogo_condiciones_alerta.sql`.
 * Si el catálogo cambia y estas pruebas siguen en verde, es que prueban otra
 * cosa: por eso se copian tal cual en vez de inventarse un esquema de juguete.
 */
const UTILIZACION_ALTA: EsquemaParametros = {
  pct: {
    tipo: "porcentaje",
    default: "50",
    etiqueta: "Utilización a partir de la cual avisar",
    min: 1,
    max: 100,
  },
};

const GASTO_INUSUAL: EsquemaParametros = {
  k: { tipo: "numero", default: "2", etiqueta: "Desviaciones sobre la media", min: 1, max: 5 },
  minimo_historial: {
    tipo: "entero",
    default: "6",
    etiqueta: "Gastos previos necesarios en la categoría",
    min: 3,
    max: 100,
  },
};

const SALDO_BAJO: EsquemaParametros = {
  monto: { tipo: "numero", default: "1000", etiqueta: "Saldo mínimo", min: 0 },
};

describe("Validación de los parámetros de una regla", () => {
  it("acepta un valor dentro del rango declarado", () => {
    const res = normalizarParametros(UTILIZACION_ALTA, { pct: "80" });
    expect(res).toEqual({ ok: true, valores: { pct: "80" } });
  });

  /**
   * La garantía de recorte: la pantalla escribe en `reglas_alerta.parametros`,
   * que es jsonb libre. Sin esto, cualquier clave del navegador acabaría en la
   * fila, donde nadie volvería a mirarla.
   */
  it("descarta las claves que el catálogo no declara", () => {
    const res = normalizarParametros(UTILIZACION_ALTA, {
      pct: "80",
      minimo_historial: "1",
      __proto__: "x",
      loQueSea: { anidado: true },
    });
    expect(res).toEqual({ ok: true, valores: { pct: "80" } });
  });

  /**
   * El fallo que la revisión adversarial destapó, y es el de esta casa:
   * devolvía verde y escribía OTRA cosa.
   *
   * `Number("")` es 0, así que el respaldo tenía que atenderse antes de
   * convertir — y se atendía volviendo al default. El resultado era que borrar
   * el umbral de una tarjeta puesta al 90% lo dejaba en 50, con "Guardado" en
   * verde y el campo en blanco: el usuario creía haber quitado el aviso y en
   * realidad se lo había puesto mucho más sensible.
   *
   * Peor: `<input type="number">` entrega `""` para CUALQUIER texto ilegible,
   * así que escribir "abc" tomaba el mismo camino y la rama "debe ser un
   * número" era inalcanzable desde la pantalla.
   */
  it("un campo vacío es un ERROR, no una vuelta silenciosa al default", () => {
    const res = normalizarParametros(UTILIZACION_ALTA, { pct: "" });
    expect(res.ok).toBe(false);
    expect(res.ok === false && res.error).toContain("no puede quedar vacío");
  });

  it("y solo con espacios, también", () => {
    expect(normalizarParametros(UTILIZACION_ALTA, { pct: "   " }).ok).toBe(false);
  });

  it("una clave AUSENTE sí toma su valor por defecto", () => {
    // Ausente no es vacío: significa que la regla se sembró antes de que el
    // catálogo tuviera ese parámetro, y ahí el default es lo correcto.
    const res = normalizarParametros(GASTO_INUSUAL, { k: "3" });
    expect(res).toEqual({ ok: true, valores: { k: "3", minimo_historial: "6" } });
  });

  it("rechaza texto que no es un número, nombrando la etiqueta visible", () => {
    const res = normalizarParametros(UTILIZACION_ALTA, { pct: "ochenta" });
    expect(res.ok).toBe(false);
    expect(res.ok === false && res.error).toContain("Utilización a partir de la cual avisar");
  });

  it("rechaza decimales donde el esquema pide un entero", () => {
    const res = normalizarParametros(GASTO_INUSUAL, { k: "2.5", minimo_historial: "6.5" });
    expect(res.ok).toBe(false);
    expect(res.ok === false && res.error).toContain("entero");
  });

  it("pero admite decimales donde el esquema pide un número", () => {
    const res = normalizarParametros(GASTO_INUSUAL, { k: "2.5", minimo_historial: "6" });
    expect(res).toEqual({ ok: true, valores: { k: "2.5", minimo_historial: "6" } });
  });

  it("rechaza por debajo del mínimo", () => {
    const res = normalizarParametros(UTILIZACION_ALTA, { pct: "0" });
    expect(res.ok).toBe(false);
    expect(res.ok === false && res.error).toContain("menor que 1");
  });

  it("rechaza por encima del máximo", () => {
    const res = normalizarParametros(UTILIZACION_ALTA, { pct: "150" });
    expect(res.ok).toBe(false);
    expect(res.ok === false && res.error).toContain("mayor que 100");
  });

  /**
   * Las formas que `Number()` acepta y `fn_param_regla` NO.
   *
   * Si esta validación fuera más permisiva que la regex de SQL, la pantalla
   * guardaría un valor que el evaluador descartaría en silencio usando su
   * respaldo cableado: el usuario vería "1e3" guardado y la regla estaría
   * evaluando con otro número.
   */
  it("rechaza notación científica, hexadecimal e Infinity, que Number() sí acepta", () => {
    expect(normalizarParametros(UTILIZACION_ALTA, { pct: "1e2" }).ok).toBe(false);
    expect(normalizarParametros(UTILIZACION_ALTA, { pct: "0x10" }).ok).toBe(false);
    expect(normalizarParametros(UTILIZACION_ALTA, { pct: "1e999" }).ok).toBe(false);
    expect(normalizarParametros(UTILIZACION_ALTA, { pct: Number.NaN }).ok).toBe(false);
  });

  /**
   * La regla dura del proyecto: el dinero no pasa por `number` de JS.
   *
   * `saldo_bajo.monto` es un umbral en pesos. El valor viaja como el string
   * exacto que se tecleó hasta el `numeric` de Postgres, sin convertirse a
   * coma flotante en ningún punto del camino.
   */
  it("un umbral de dinero llega a la base como el string exacto que se escribió", () => {
    const res = normalizarParametros(SALDO_BAJO, { monto: "999999999999999.99" });
    expect(res).toEqual({ ok: true, valores: { monto: "999999999999999.99" } });
    // La contraprueba de por qué importa, y no es teórica: ese mismo importe
    // pasado por `number` se convierte en 1000000000000000. El céntimo no se
    // redondea, desaparece el importe entero.
    expect(String(Number("999999999999999.99"))).toBe("1000000000000000");
  });

  it("conserva los decimales tal cual, sin normalizarlos", () => {
    expect(normalizarParametros(SALDO_BAJO, { monto: "2500.50" })).toEqual({
      ok: true,
      valores: { monto: "2500.50" },
    });
  });
});

describe("Parámetros que esta pantalla no sabe editar", () => {
  const CON_DESCONOCIDO: EsquemaParametros = {
    pct: { tipo: "porcentaje", default: "50", etiqueta: "Porcentaje", min: 1, max: 100 },
    modo: { tipo: "desconocido", default: "", etiqueta: "Modo" },
  };

  /**
   * Si el catálogo gana mañana un parámetro que no es numérico, la pantalla no
   * puede pintarlo — pero tampoco puede BORRARLO. Emitirlo ausente haría que la
   * escritura lo quitara de la fila y `fn_param_regla` pasara a usar su
   * respaldo cableado: el evaluador cambiaría de comportamiento porque alguien
   * abrió una pantalla de configuración y pulsó Guardar.
   */
  it("no se emiten, para que la capa de servidor los copie de lo que ya había", () => {
    const res = normalizarParametros(CON_DESCONOCIDO, { pct: "80", modo: "loQueSea" });
    expect(res).toEqual({ ok: true, valores: { pct: "80" } });
  });

  it("tampoco se pintan en el formulario", () => {
    expect(valoresParaFormulario(CON_DESCONOCIDO, { pct: 80, modo: "x" })).toEqual({ pct: "80" });
  });

  it("esEditable los distingue", () => {
    expect(esEditable(CON_DESCONOCIDO.pct)).toBe(true);
    expect(esEditable(CON_DESCONOCIDO.modo)).toBe(false);
  });
});

describe("Canales de una regla", () => {
  it("in_app está siempre, aunque no se pida", () => {
    expect(normalizarCanales([])).toEqual(["in_app"]);
    expect(normalizarCanales(null)).toEqual(["in_app"]);
  });

  it("añade los canales editables que se piden", () => {
    expect(normalizarCanales(["push", "correo"])).toEqual(["in_app", "push", "correo"]);
  });

  it("descarta canales que el despachador no sabe atender", () => {
    // Sin esto, un canal inventado viajaría a `alertas_generadas.canal` y
    // quedaría ahí como histórico de un envío que nunca pudo ocurrir.
    expect(normalizarCanales(["push", "paloma_mensajera"])).toEqual(["in_app", "push"]);
  });

  it("no duplica in_app si ya venía en la lista", () => {
    expect(normalizarCanales(["in_app", "in_app", "push"])).toEqual(["in_app", "push"]);
  });
});

describe("Del catálogo al formulario", () => {
  it("muestra lo guardado cuando existe", () => {
    expect(valoresParaFormulario(UTILIZACION_ALTA, { pct: 80 })).toEqual({ pct: "80" });
  });

  it("lee igual un jsonb que guarda número y uno que guarda string", () => {
    // La columna tiene las dos formas: `fn_sembrar_reglas_alerta` escribe
    // números y esta pantalla escribe strings. `->>` de Postgres las lee igual,
    // y el formulario también tiene que hacerlo.
    expect(valoresParaFormulario(UTILIZACION_ALTA, { pct: "80" })).toEqual({ pct: "80" });
  });

  it("devuelve el valor guardado VERBATIM, sin pasarlo por Number()", () => {
    expect(valoresParaFormulario(SALDO_BAJO, { monto: "999999999999999.99" })).toEqual({
      monto: "999999999999999.99",
    });
  });

  /**
   * El caso real: la regla se sembró cuando `gasto_inusual` solo tenía `k`, y
   * después el catálogo ganó `minimo_historial`. El formulario no puede dejar
   * ese campo en blanco — el usuario guardaría y creería haberlo fijado.
   */
  it("rellena con el default el parámetro que la regla no tiene todavía", () => {
    expect(valoresParaFormulario(GASTO_INUSUAL, { k: 3 })).toEqual({
      k: "3",
      minimo_historial: "6",
    });
  });

  it("sobrevive a parámetros nulos o corrompidos a mano", () => {
    expect(valoresParaFormulario(UTILIZACION_ALTA, null)).toEqual({ pct: "50" });
    expect(valoresParaFormulario(UTILIZACION_ALTA, { pct: "no-es-un-numero" })).toEqual({
      pct: "50",
    });
  });
});

describe("Lectura defensiva del jsonb del catálogo", () => {
  it("lee un esquema bien formado", () => {
    const esquema = leerEsquema({
      dias: { tipo: "entero", default: 3, etiqueta: "Días de antelación", min: 0, max: 28 },
    });
    expect(esquema.dias).toEqual({
      tipo: "entero",
      default: "3",
      etiqueta: "Días de antelación",
      min: 0,
      max: 28,
    });
  });

  it("min: 0 se conserva — es un límite, no un valor ausente", () => {
    // `Number.isFinite(0)` es true pero `0 || undefined` es undefined: la
    // comprobación ingenua habría dejado pasar días negativos.
    expect(leerEsquema({ d: { tipo: "entero", default: 1, etiqueta: "D", min: 0 } }).d.min).toBe(0);
  });

  it("un jsonb vacío o de otra forma da un esquema vacío en vez de romper", () => {
    expect(leerEsquema({})).toEqual({});
    expect(leerEsquema(null)).toEqual({});
    expect(leerEsquema([1, 2])).toEqual({});
    expect(leerEsquema("{}")).toEqual({});
  });

  /**
   * Antes esto devolvía `default: 0`, y el formulario pintaba un cero que nadie
   * había escrito: guardar esa tarjeta pisaba el valor real con un cero.
   */
  it("un tipo desconocido queda NO editable, no se convierte en un cero", () => {
    const esquema = leerEsquema({ x: { tipo: "color", default: "rojo", etiqueta: "X" } });
    expect(esquema.x.tipo).toBe("desconocido");
    expect(esEditable(esquema.x)).toBe(false);
  });

  it("un tipo conocido con un default que no es número tampoco es editable", () => {
    const esquema = leerEsquema({ x: { tipo: "numero", default: "auto", etiqueta: "X" } });
    expect(esEditable(esquema.x)).toBe(false);
  });
});
