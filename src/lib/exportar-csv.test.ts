import { describe, it, expect } from "vitest";
import {
  escaparCampoCsv,
  construirCsv,
  conBomUtf8,
  movimientosACsv,
  cuentasACsv,
  deudasACsv,
  metasACsv,
  presupuestoACsv,
  tasaFraccionAPorcentaje,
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

// ── Resto de entidades (portabilidad completa) ───────────────────────────

describe("tasaFraccionAPorcentaje", () => {
  it("convierte la fracción almacenada al porcentaje que el usuario reconoce", () => {
    expect(tasaFraccionAPorcentaje("0.240000")).toBe("24");
    expect(tasaFraccionAPorcentaje("0.185")).toBe("18.5");
  });

  it("no arrastra el ruido de la coma flotante a la hoja de cálculo", () => {
    // 0.24 * 100 en coma flotante es 24.000000000000004: el usuario lo leería
    // como un error del sistema.
    expect(tasaFraccionAPorcentaje("0.24")).not.toContain("000000000");
  });

  it("distingue 'sin tasa' de 'tasa cero'", () => {
    expect(tasaFraccionAPorcentaje(null)).toBeNull();
    expect(tasaFraccionAPorcentaje("")).toBeNull();
    expect(tasaFraccionAPorcentaje("0")).toBe("0");
  });
});

describe("cuentasACsv", () => {
  const base = {
    nombre: "Popular Nómina",
    tipo: "bancaria",
    banco: "Banco Popular",
    moneda: "DOP",
    saldoActual: "25000.00",
    cuentaPadre: null,
    fechaUltimaConciliacion: null,
  };

  it("traduce el enum de tipo al término de la interfaz", () => {
    expect(cuentasACsv([{ ...base, tipo: "billetera_digital" }])).toContain("Billetera digital");
  });

  it("no toca el saldo exacto de NUMERIC", () => {
    expect(cuentasACsv([{ ...base, saldoActual: "1234567.89" }])).toContain("1234567.89");
  });

  it("nombra la cuenta que contiene a un bolsillo virtual", () => {
    const csv = cuentasACsv([{ ...base, tipo: "bolsillo_virtual", cuentaPadre: "Ahorros" }]);
    expect(csv).toContain("Bolsillo virtual");
    expect(csv).toContain("Ahorros");
  });
});

describe("deudasACsv", () => {
  const base = {
    nombre: "Préstamo Personal",
    tipo: "prestamo_personal",
    acreedor: "Banreservas",
    moneda: "DOP",
    montoOriginal: "200000.00",
    saldoActual: "135000.00",
    tasaValor: "0.185000",
    tasaTipo: "nominal_anual",
    sistemaAmortizacion: "frances",
    plazoMeses: 36,
    cuotaFija: "6500.00",
    diaPago: 5,
  };

  it("exporta la tasa como porcentaje, no como la fracción almacenada", () => {
    expect(deudasACsv([base])).toContain("18.5");
  });

  it("aguanta una deuda informal sin tasa ni sistema de amortización", () => {
    const csv = deudasACsv([
      {
        ...base,
        tipo: "prestamo_informal",
        tasaValor: null,
        tasaTipo: null,
        sistemaAmortizacion: null,
        plazoMeses: null,
        cuotaFija: null,
        diaPago: null,
      },
    ]);
    const filas = csv.split("\r\n");
    // 12 columnas ⇒ 11 separadores, aunque seis vengan vacías.
    expect(filas[1].split(";").length).toBe(12);
    expect(csv).toContain("Préstamo informal");
  });
});

describe("metasACsv", () => {
  const base = {
    nombre: "Viaje a Europa",
    tipo: "meta_compra",
    paraQue: "Vacaciones familiares",
    moneda: "DOP",
    montoObjetivo: "80000.00",
    acumulado: "45000.00",
    fechaObjetivo: "2026-12-15",
    prioridad: 1,
    bolsillo: "Bolsillo viaje",
  };

  it("exporta el acumulado tal cual llega del bolsillo vinculado", () => {
    expect(metasACsv([base])).toContain("45000.00");
  });

  it("una meta sin bolsillo todavía reporta 0.00, no un hueco", () => {
    const csv = metasACsv([{ ...base, acumulado: "0.00", bolsillo: null }]);
    expect(csv).toContain("0.00");
  });

  it("un fondo de emergencia no tiene fecha objetivo y no la finge", () => {
    const csv = metasACsv([
      { ...base, tipo: "fondo_emergencia", fechaObjetivo: null, montoObjetivo: null },
    ]);
    expect(csv).toContain("Fondo de emergencia");
    const filas = csv.split("\r\n");
    expect(filas[1].split(";").length).toBe(9);
  });
});

describe("presupuestoACsv", () => {
  const base = {
    periodoInicio: "2026-08-01",
    periodoFin: "2026-08-31",
    periodicidad: "mensual",
    cerrado: false,
    destino: "Alimentación",
    destinoTipo: "Categoría" as const,
    modoAsignacion: "monto_fijo",
    montoFijo: "8000.00",
    porcentaje: null,
    rollover: true,
  };

  it("repite el periodo en cada línea para que la hoja sea filtrable", () => {
    const csv = presupuestoACsv([base, { ...base, destino: "Transporte" }]);
    const filas = csv.split("\r\n");
    expect(filas).toHaveLength(3); // cabecera + 2 líneas
    expect(filas[1]).toContain("2026-08-01");
    expect(filas[2]).toContain("2026-08-01");
  });

  it("distingue una línea por porcentaje de una por monto fijo", () => {
    const csv = presupuestoACsv([
      { ...base, modoAsignacion: "porcentaje", montoFijo: null, porcentaje: "15.00" },
    ]);
    expect(csv).toContain("Porcentaje");
    expect(csv).toContain("15.00");
  });

  it("marca las líneas asignadas a una meta y no a una categoría", () => {
    const csv = presupuestoACsv([
      { ...base, destino: "Fondo de emergencia", destinoTipo: "Meta" },
    ]);
    expect(csv).toContain("Meta");
  });
});
