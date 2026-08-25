/**
 * Construcción de CSV para la exportación de datos del usuario.
 *
 * Es un motor puro y sin dependencias: recibe filas, devuelve texto. Así se
 * puede testear con Vitest (regla del proyecto) sin base de datos ni navegador.
 *
 * Las cifras de dinero se escriben TAL CUAL llegan de Postgres (string exacto
 * de una columna NUMERIC). No se convierten a `number` en ningún punto: una
 * exportación que redondea centavos es peor que no exportar, porque el usuario
 * la abre en una hoja de cálculo y la trata como verdad.
 */

/** Separador. Se usa `;` porque Excel en locales con coma decimal parte por `,`. */
const SEPARADOR = ";";

/**
 * Escapa un valor para CSV según RFC 4180: se entrecomilla si contiene el
 * separador, comillas o saltos de línea, y las comillas internas se duplican.
 *
 * Un `=` o `+` al inicio se neutraliza anteponiendo un apóstrofo: Excel
 * interpretaría `=1+1` como fórmula, y una descripción que empiece por `=` se
 * convierte en un vector de inyección de fórmulas (CSV injection).
 */
export function escaparCampoCsv(valor: string | number | boolean | null | undefined): string {
  if (valor === null || valor === undefined) return "";

  let texto = String(valor);

  if (/^[=+\-@\t\r]/.test(texto)) {
    texto = `'${texto}`;
  }

  if (texto.includes(SEPARADOR) || texto.includes('"') || /[\n\r]/.test(texto)) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

/** Convierte una tabla (cabecera + filas) en texto CSV. */
export function construirCsv(
  cabeceras: string[],
  filas: Array<Array<string | number | boolean | null | undefined>>,
): string {
  const lineas = [
    cabeceras.map(escaparCampoCsv).join(SEPARADOR),
    ...filas.map((fila) => fila.map(escaparCampoCsv).join(SEPARADOR)),
  ];
  // CRLF es lo que espera Excel; el resto de herramientas lo aceptan igual.
  return lineas.join("\r\n");
}

/**
 * Antepone el BOM de UTF-8.
 *
 * Sin él, Excel en Windows abre el archivo como ANSI y los acentos se ven como
 * "MÃ©dico". Es la diferencia entre una exportación usable y una que el usuario
 * cree corrupta.
 */
export function conBomUtf8(csv: string): string {
  return `﻿${csv}`;
}

export interface FilaMovimientoExportable {
  fecha: string;
  tipo: string;
  descripcion: string | null;
  categoria: string | null;
  cuenta: string | null;
  monto: string;
  moneda: string;
  conciliado: boolean;
  notas: string | null;
}

export const CABECERAS_MOVIMIENTOS = [
  "Fecha",
  "Tipo",
  "Descripción",
  "Categoría",
  "Cuenta",
  "Monto",
  "Moneda",
  "Conciliado",
  "Notas",
];

/** Traduce el enum de la base al término que el usuario ve en la app. */
const NOMBRE_TIPO: Record<string, string> = {
  ingreso: "Ingreso",
  gasto: "Gasto",
  transferencia_interna: "Transferencia interna",
  pago_deuda: "Pago de deuda",
  ajuste: "Ajuste",
};

export function movimientosACsv(filas: FilaMovimientoExportable[]): string {
  return conBomUtf8(
    construirCsv(
      CABECERAS_MOVIMIENTOS,
      filas.map((m) => [
        m.fecha,
        NOMBRE_TIPO[m.tipo] ?? m.tipo,
        m.descripcion,
        m.categoria,
        m.cuenta,
        m.monto, // string exacto de NUMERIC, nunca un float
        m.moneda,
        m.conciliado ? "Sí" : "No",
        m.notas,
      ]),
    ),
  );
}

// ── Cuentas ──────────────────────────────────────────────────────────────

export interface FilaCuentaExportable {
  nombre: string;
  tipo: string;
  banco: string | null;
  moneda: string;
  saldoActual: string;
  /** Cuenta real que contiene el bolsillo virtual, si lo es. */
  cuentaPadre: string | null;
  fechaUltimaConciliacion: string | null;
}

export const CABECERAS_CUENTAS = [
  "Nombre",
  "Tipo",
  "Banco",
  "Moneda",
  "Saldo actual",
  "Contenida en",
  "Última conciliación",
];

const NOMBRE_TIPO_CUENTA: Record<string, string> = {
  bancaria: "Bancaria",
  efectivo: "Efectivo",
  billetera_digital: "Billetera digital",
  bolsillo_virtual: "Bolsillo virtual",
  inversion: "Inversión",
};

export function cuentasACsv(filas: FilaCuentaExportable[]): string {
  return conBomUtf8(
    construirCsv(
      CABECERAS_CUENTAS,
      filas.map((c) => [
        c.nombre,
        NOMBRE_TIPO_CUENTA[c.tipo] ?? c.tipo,
        c.banco,
        c.moneda,
        c.saldoActual,
        c.cuentaPadre,
        c.fechaUltimaConciliacion,
      ]),
    ),
  );
}

// ── Deudas ───────────────────────────────────────────────────────────────

export interface FilaDeudaExportable {
  nombre: string;
  tipo: string;
  acreedor: string | null;
  moneda: string;
  montoOriginal: string;
  saldoActual: string;
  /** Fracción tal cual está en `deudas.tasa_valor` (0.24 = 24%). */
  tasaValor: string | null;
  tasaTipo: string | null;
  sistemaAmortizacion: string | null;
  plazoMeses: number | null;
  cuotaFija: string | null;
  diaPago: number | null;
}

export const CABECERAS_DEUDAS = [
  "Nombre",
  "Tipo",
  "Acreedor",
  "Moneda",
  "Monto original",
  "Saldo actual",
  "Tasa anual (%)",
  "Tipo de tasa",
  "Sistema de amortización",
  "Plazo (meses)",
  "Cuota fija",
  "Día de pago",
];

const NOMBRE_TIPO_DEUDA: Record<string, string> = {
  tarjeta_credito: "Tarjeta de crédito",
  prestamo_personal: "Préstamo personal",
  prestamo_vehicular: "Préstamo vehicular",
  hipoteca: "Hipoteca",
  prestamo_informal: "Préstamo informal",
};

/**
 * La tasa se guarda como fracción (0.24) y se exporta como porcentaje (24).
 *
 * Se formatea con 4 decimales y sin pasar por la aritmética de coma flotante
 * más de lo imprescindible: es un ratio, no dinero, pero un `0.24 * 100 =
 * 24.000000000000004` en la hoja de cálculo del usuario se lee como un error
 * del sistema.
 */
export function tasaFraccionAPorcentaje(fraccion: string | null): string | null {
  if (fraccion === null || fraccion === "") return null;
  const n = Number(fraccion);
  if (!Number.isFinite(n)) return null;
  return (Math.round(n * 1_000_000) / 10_000).toString();
}

export function deudasACsv(filas: FilaDeudaExportable[]): string {
  return conBomUtf8(
    construirCsv(
      CABECERAS_DEUDAS,
      filas.map((d) => [
        d.nombre,
        NOMBRE_TIPO_DEUDA[d.tipo] ?? d.tipo,
        d.acreedor,
        d.moneda,
        d.montoOriginal,
        d.saldoActual,
        tasaFraccionAPorcentaje(d.tasaValor),
        d.tasaTipo,
        d.sistemaAmortizacion,
        d.plazoMeses,
        d.cuotaFija,
        d.diaPago,
      ]),
    ),
  );
}

// ── Metas / objetivos de ahorro ──────────────────────────────────────────

export interface FilaMetaExportable {
  nombre: string;
  tipo: string;
  paraQue: string | null;
  moneda: string;
  montoObjetivo: string | null;
  /** Saldo real del bolsillo vinculado; nunca una columna cacheada (§0008). */
  acumulado: string;
  fechaObjetivo: string | null;
  prioridad: number | null;
  bolsillo: string | null;
}

export const CABECERAS_METAS = [
  "Nombre",
  "Tipo",
  "Para qué",
  "Moneda",
  "Monto objetivo",
  "Acumulado",
  "Fecha objetivo",
  "Prioridad",
  "Bolsillo",
];

const NOMBRE_TIPO_META: Record<string, string> = {
  meta_compra: "Meta de compra",
  sinking_fund: "Fondo específico",
  fondo_emergencia: "Fondo de emergencia",
  reto_ahorro: "Reto de ahorro",
};

export function metasACsv(filas: FilaMetaExportable[]): string {
  return conBomUtf8(
    construirCsv(
      CABECERAS_METAS,
      filas.map((m) => [
        m.nombre,
        NOMBRE_TIPO_META[m.tipo] ?? m.tipo,
        m.paraQue,
        m.moneda,
        m.montoObjetivo,
        m.acumulado,
        m.fechaObjetivo,
        m.prioridad,
        m.bolsillo,
      ]),
    ),
  );
}

// ── Presupuesto ──────────────────────────────────────────────────────────

export interface FilaPresupuestoExportable {
  periodoInicio: string;
  periodoFin: string;
  periodicidad: string;
  cerrado: boolean;
  /** Categoría o meta: una línea apunta a exactamente una de las dos (§0007). */
  destino: string | null;
  destinoTipo: "Categoría" | "Meta";
  modoAsignacion: string;
  montoFijo: string | null;
  porcentaje: string | null;
  rollover: boolean;
}

export const CABECERAS_PRESUPUESTO = [
  "Periodo desde",
  "Periodo hasta",
  "Periodicidad",
  "Cerrado",
  "Asignado a",
  "Tipo de destino",
  "Modo",
  "Monto fijo",
  "Porcentaje",
  "Arrastra saldo",
];

export function presupuestoACsv(filas: FilaPresupuestoExportable[]): string {
  return conBomUtf8(
    construirCsv(
      CABECERAS_PRESUPUESTO,
      filas.map((p) => [
        p.periodoInicio,
        p.periodoFin,
        p.periodicidad,
        p.cerrado ? "Sí" : "No",
        p.destino,
        p.destinoTipo,
        p.modoAsignacion === "monto_fijo" ? "Monto fijo" : "Porcentaje",
        p.montoFijo,
        p.porcentaje,
        p.rollover ? "Sí" : "No",
      ]),
    ),
  );
}

/** Nombre de archivo estable y ordenable: `koontar-movimientos-2026-08-23.csv`. */
export function nombreArchivoExport(prefijo: string, fecha: Date): string {
  const iso = fecha.toISOString().slice(0, 10);
  return `koontar-${prefijo}-${iso}.csv`;
}
