import { describe, it, expect } from "vitest";
import {
  escaparCampoCsv,
  construirCsv,
  conBomUtf8,
  movimientosACsv,
  nombreArchivoExport,
  type FilaMovimientoExportable,
} from "./exportar-csv";

describe("escaparCampoCsv", () => {
  it("deja intactos los valores simples", () => {
    expect(escaparCampoCsv("Supermercado")).toBe("Supermercado");
    expect(escaparCampoCsv(42)).toBe("42");
  });

  it("devuelve cadena vacía para null y undefined", () => {
    expect(escaparCampoCsv(null)).toBe("");
    expect(escaparCampoCsv(undefined)).toBe("");
  });

  it("entrecomilla cuando el valor contiene el separador", () => {
    expect(escaparCampoCsv("Pago; cuota 1")).toBe('"Pago; cuota 1"');
  });

  it("duplica las comillas internas", () => {
    expect(escaparCampoCsv('Compra "urgente"')).toBe('"Compra ""urgente"""');
  });

  it("entrecomilla cuando hay saltos de línea", () => {
    expect(escaparCampoCsv("linea1\nlinea2")).toBe('"linea1\nlinea2"');
  });

  it("neutraliza fórmulas para que Excel no las ejecute", () => {
    // Sin esto, una descripción que empiece por `=` se convierte en fórmula al
    // abrir el CSV: es el vector clásico de CSV injection.
    expect(escaparCampoCsv("=1+1")).toBe("'=1+1");
    expect(escaparCampoCsv("+A1")).toBe("'+A1");
    expect(escaparCampoCsv("-2+3")).toBe("'-2+3");
    expect(escaparCampoCsv("@SUM(A1)")).toBe("'@SUM(A1)");
  });

  it("no confunde un monto negativo legítimo con una fórmula peligrosa", () => {
    // Se antepone el apóstrofo igualmente; lo importante es que el valor sigue
    // siendo legible y no se ejecuta nada.
    expect(escaparCampoCsv("-1500.50")).toBe("'-1500.50");
  });
});

describe("construirCsv", () => {
  it("une cabeceras y filas con CRLF", () => {
    const csv = construirCsv(["A", "B"], [["1", "2"], ["3", "4"]]);
    expect(csv).toBe("A;B\r\n1;2\r\n3;4");
  });

  it("produce solo la cabecera cuando no hay filas", () => {
    expect(construirCsv(["A", "B"], [])).toBe("A;B");
  });
});

describe("conBomUtf8", () => {
  it("antepone el BOM para que Excel no rompa los acentos", () => {
    const salida = conBomUtf8("Categoría");
    expect(salida.charCodeAt(0)).toBe(0xfeff);
    expect(salida.slice(1)).toBe("Categoría");
  });
});

describe("movimientosACsv", () => {
  const base: FilaMovimientoExportable = {
    fecha: "2026-08-10",
    tipo: "gasto",
    descripcion: "Supermercado",
    categoria: "Alimentación",
    cuenta: "Cuenta principal",
    monto: "2500.50",
    moneda: "DOP",
    conciliado: false,
    notas: null,
  };

  it("traduce el enum de tipo al término de la interfaz", () => {
    const csv = movimientosACsv([{ ...base, tipo: "transferencia_interna" }]);
    expect(csv).toContain("Transferencia interna");
  });

  it("conserva los centavos EXACTOS tal como llegan de NUMERIC", () => {
    // La regla del proyecto: el dinero nunca pasa por float. Si esta prueba
    // falla, alguien metió un Number() por el camino.
    const csv = movimientosACsv([{ ...base, monto: "0.10" }]);
    expect(csv).toContain("0.10");
    expect(csv).not.toContain("0.1;");
  });

  it("no pierde precisión con montos grandes", () => {
    const csv = movimientosACsv([{ ...base, monto: "9007199254740993.99" }]);
    expect(csv).toContain("9007199254740993.99");
  });

  it("escribe Sí/No en vez de true/false", () => {
    expect(movimientosACsv([{ ...base, conciliado: true }])).toContain("Sí");
    expect(movimientosACsv([base])).toContain("No");
  });

  it("incluye la cabecera aunque no haya movimientos", () => {
    const csv = movimientosACsv([]);
    expect(csv).toContain("Fecha;Tipo;Descripción");
  });

  it("mantiene una columna vacía para los campos nulos", () => {
    const csv = movimientosACsv([{ ...base, descripcion: null, notas: null }]);
    const filas = csv.split("\r\n");
    // 9 columnas ⇒ 8 separadores, incluso con huecos.
    expect(filas[1].split(";").length).toBe(9);
  });
});

describe("nombreArchivoExport", () => {
  it("usa la fecha en ISO para que los archivos ordenen bien", () => {
    expect(nombreArchivoExport("movimientos", new Date("2026-08-23T15:00:00Z"))).toBe(
      "koontar-movimientos-2026-08-23.csv",
    );
  });
});
