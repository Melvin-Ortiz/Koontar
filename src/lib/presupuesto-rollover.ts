/**
 * Rollover de presupuesto (doc 5.2.8, "estilo sobres"): el sobrante o
 * faltante de una categoría con rollover activo se suma al límite del
 * periodo siguiente. `presupuesto_lineas.rollover` existía en el esquema
 * desde 0007 y `v_presupuesto_lineas_ejecucion` ya lo exponía, pero nada en
 * el cálculo de `monto_presupuestado` lo usaba -- el switch se guardaba y se
 * mostraba, sin ningún efecto real (auditoría, "🔍 no verificado").
 *
 * `varianza` en la vista = monto_real − monto_presupuestado (positivo =
 * gastó de más, negativo = le sobró). El rollover resta esa varianza al
 * límite base del periodo siguiente: un sobrante (varianza negativa) suma al
 * nuevo límite; un exceso (varianza positiva) lo resta.
 */

import type { Dinero } from "dinero.js";
import { restarMontos } from "./money";

/**
 * Nuevo límite de la línea con rollover activo. Recibe Dinero.js, nunca
 * números crudos -- mismo borde que el resto del motor financiero.
 */
export function aplicarRollover(montoBase: Dinero<number>, varianzaPeriodoAnterior: Dinero<number>): Dinero<number> {
  return restarMontos(montoBase, varianzaPeriodoAnterior);
}
