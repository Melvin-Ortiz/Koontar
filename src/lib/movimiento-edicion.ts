/**
 * Reglas puras de edición/anulación de movimientos (§5.1.2, §5.19).
 *
 * La reversión y reaplicación del efecto en saldo (cuentas, deudas, tarjeta)
 * NO vive aquí: la resuelven los triggers de la BD
 * (`fn_movimientos_actualizar_saldo_cuentas`, `fn_movimientos_actualizar_saldo_deudas_pago`,
 * `fn_movimientos_actualizar_saldo_deudas_tarjeta`), que ya reaccionan a UPDATE
 * simétricamente (revierten el efecto de `old` si estaba activo, aplican el de
 * `new` si queda activo) desde que se escribieron por primera vez — confirmado
 * leyendo su código fuente antes de escribir esta capa, no asumido. Reescribir
 * esa aritmética en TypeScript aquí sería la lógica de cálculo paralela que el
 * proyecto prohíbe (CLAUDE.md). Lo que sí es lógica de aplicación pura es:
 * qué tipos se pueden editar, y qué combinación de columnas (cuenta_origen_id/
 * cuenta_destino_id/tarjeta_id) le corresponde a cada tipo — para no dejar a
 * medias el CHECK `chk_movimientos_gasto_medio_pago` al cambiar, por ejemplo,
 * un gasto de "pagado con cuenta" a "pagado con tarjeta".
 */

/**
 * pago_deuda no se puede editar: afecta la tabla de amortización y el saldo
 * de la deuda de una forma más delicada que los otros cuatro tipos. El
 * camino seguro es anular y registrar uno nuevo (decisión de alcance
 * explícita, no un descuido).
 */
export function puedeEditarseTipo(tipo: string): boolean {
  return tipo !== "pago_deuda";
}

export interface CuentasPorTipoInput {
  cuentaOrigenId?: string | null;
  cuentaDestinoId?: string | null;
  tarjetaId?: string | null;
}

export interface CuentasPorTipoResultado {
  cuenta_origen_id: string | null;
  cuenta_destino_id: string | null;
  tarjeta_id: string | null;
}

/**
 * Para un tipo dado (ingreso/gasto/transferencia_interna/ajuste — pago_deuda
 * excluido, ver `puedeEditarseTipo`), calcula exactamente qué columnas de
 * cuenta van pobladas y cuáles deben ir explícitamente a `null`. Necesario
 * porque un UPDATE, a diferencia de un INSERT, puede dejar una columna vieja
 * con un valor que ya no aplica (ej. cambiar un gasto de "con tarjeta" a "con
 * cuenta" sin anular `tarjeta_id` violaría `chk_movimientos_gasto_medio_pago`).
 */
export function construirCuentasPorTipo(
  tipo: string,
  input: CuentasPorTipoInput,
): CuentasPorTipoResultado {
  switch (tipo) {
    case "ingreso":
      return { cuenta_origen_id: null, cuenta_destino_id: input.cuentaDestinoId ?? null, tarjeta_id: null };
    case "gasto":
      return input.tarjetaId
        ? { cuenta_origen_id: null, cuenta_destino_id: null, tarjeta_id: input.tarjetaId }
        : { cuenta_origen_id: input.cuentaOrigenId ?? null, cuenta_destino_id: null, tarjeta_id: null };
    case "transferencia_interna":
      return {
        cuenta_origen_id: input.cuentaOrigenId ?? null,
        cuenta_destino_id: input.cuentaDestinoId ?? null,
        tarjeta_id: null,
      };
    case "ajuste":
      return { cuenta_origen_id: input.cuentaOrigenId ?? null, cuenta_destino_id: null, tarjeta_id: null };
    default:
      throw new Error(`Tipo de movimiento no editable: "${tipo}"`);
  }
}
