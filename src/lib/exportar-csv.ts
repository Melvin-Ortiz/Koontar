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

/** Nombre de archivo estable y ordenable: `koontar-movimientos-2026-08-23.csv`. */
export function nombreArchivoExport(prefijo: string, fecha: Date): string {
  const iso = fecha.toISOString().slice(0, 10);
  return `koontar-${prefijo}-${iso}.csv`;
}
