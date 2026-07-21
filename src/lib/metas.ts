/**
 * Motor de Cálculo y Proyección de Metas.
 * Basado en las especificaciones del documento maestro (§5.6.3).
 */

/**
 * Cuota periódica necesaria sin rendimiento (§5.6.3):
 * A = (M - S) / n
 * M = Monto objetivo, S = Ya acumulado, n = Períodos restantes
 */
export function calcularCuotaMeta(montoObjetivo: number, acumulado: number, periodosRestantes: number): number {
  if (periodosRestantes <= 0) return 0;
  const saldoPendiente = Math.max(0, montoObjetivo - acumulado);
  return Math.round((saldoPendiente / periodosRestantes) * 100) / 100;
}

/**
 * Períodos necesarios / Fecha estimada dado un aporte periódico (§5.6.3):
 * n = (M - S) / A
 */
export function calcularPeriodosEstimadosMeta(montoObjetivo: number, acumulado: number, aportePeriodico: number): number {
  if (aportePeriodico <= 0) return Infinity;
  const saldoPendiente = Math.max(0, montoObjetivo - acumulado);
  return Math.ceil((saldoPendiente / aportePeriodico) * 100) / 100;
}
