/**
 * Motor de Presupuesto Multi-Método.
 * Basado en las especificaciones del documento maestro (§5.2.1, §5.2.7).
 */

export interface PlantillaPorcentual {
  necesidadesPct: number;
  deseosPct: number;
  ahorroPct: number;
}

export const PLANTILLAS_PRESUPUESTO: Record<string, PlantillaPorcentual> = {
  "50/30/20": { necesidadesPct: 50, deseosPct: 30, ahorroPct: 20 },
  "70/20/10": { necesidadesPct: 70, deseosPct: 0, ahorroPct: 30 }, // 20% ahorro + 10% deuda
  "80/20": { necesidadesPct: 80, deseosPct: 0, ahorroPct: 20 },
};

/**
 * Aplica una plantilla porcentual (§5.2.7) al ingreso del período.
 */
export function calcularPresupuestoPorcentual(ingresoTotal: number, plantillaNombre: "50/30/20" | "70/20/10" | "80/20") {
  const p = PLANTILLAS_PRESUPUESTO[plantillaNombre];
  if (!p) throw new Error(`Plantilla no válida: ${plantillaNombre}`);

  return {
    necesidades: Math.round((ingresoTotal * (p.necesidadesPct / 100)) * 100) / 100,
    deseos: Math.round((ingresoTotal * (p.deseosPct / 100)) * 100) / 100,
    ahorro: Math.round((ingresoTotal * (p.ahorroPct / 100)) * 100) / 100,
  };
}

/**
 * Valida si un presupuesto cumple con Presupuesto Base Cero (ZBB §5.2.1):
 * Asignado Total === Ingreso Total (Remanente sin asignar === 0).
 */
export function validarZeroBasedBudget(ingresoTotal: number, asignacionesTotal: number): { esZBB: boolean; remanente: number } {
  const remanente = Math.round((ingresoTotal - asignacionesTotal) * 100) / 100;
  return {
    esZBB: Math.abs(remanente) < 0.01,
    remanente,
  };
}

/**
 * Análisis de varianza de presupuesto (§5.2.8):
 * Varianza = Real - Presupuesto
 * Varianza % = Varianza / Presupuesto
 */
export function calcularVarianzaPresupuesto(montoPresupuestado: number, montoReal: number) {
  const varianza = Math.round((montoReal - montoPresupuestado) * 100) / 100;
  const varianzaPct = montoPresupuestado > 0 ? Math.round((varianza / montoPresupuestado) * 10000) / 100 : 0;
  return {
    varianza,
    varianzaPct,
    excedido: varianza > 0,
  };
}
