/**
 * Motor de Amortización de Deudas y Estrategias de Pago.
 * Basado en las especificaciones del documento maestro (§5.4.2, §5.4.3, §5.4.4).
 */

export interface CuotaAmortizacion {
  numero: number;
  saldoInicial: number;
  cuota: number;
  interes: number;
  capital: number;
  saldoFinal: number;
}

/**
 * Trampa de tasas (§5.4.2): Convierte TNA (Tasa Nominal Anual) a TEA (Tasa Efectiva Anual) con capitalización mensual.
 * TEA = (1 + TNA/12)^12 - 1
 */
export function calcularTEA(tna: number): number {
  const tasaMensual = tna / 12;
  return Math.pow(1 + tasaMensual, 12) - 1;
}

/**
 * Método Francés (Cuota Fija) (§5.4.3):
 * Cuota = P * [ i * (1+i)^n ] / [ (1+i)^n - 1 ]
 * Fixture del spec: P = 100,000, TNA = 24% (i = 0.02 mensual), n = 12 cuotas.
 * Cuota esperada = 9,455.96
 */
export function calcularCuotaFrancesa(principal: number, tasaMensual: number, numCuotas: number): number {
  if (tasaMensual === 0) return principal / numCuotas;
  const factor = Math.pow(1 + tasaMensual, numCuotas);
  const cuota = principal * ((tasaMensual * factor) / (factor - 1));
  return Math.round(cuota * 100) / 100;
}

/**
 * Autogenera la tabla de amortización completa (método francés).
 */
export function generarTablaAmortizacion(principal: number, tasaMensual: number, numCuotas: number): CuotaAmortizacion[] {
  const cuotaFija = calcularCuotaFrancesa(principal, tasaMensual, numCuotas);
  const tabla: CuotaAmortizacion[] = [];
  let saldo = principal;

  for (let k = 1; k <= numCuotas; k++) {
    const interes = Math.round(saldo * tasaMensual * 100) / 100;
    let capital = Math.round((cuotaFija - interes) * 100) / 100;
    if (k === numCuotas) {
      capital = saldo; // Ajuste final de centavos
    }
    const saldoFinal = Math.max(0, Math.round((saldo - capital) * 100) / 100);

    tabla.push({
      numero: k,
      saldoInicial: saldo,
      cuota: Math.round((capital + interes) * 100) / 100,
      interes,
      capital,
      saldoFinal,
    });

    saldo = saldoFinal;
  }

  return tabla;
}

export interface DeudaEstrategia {
  id: string;
  nombre: string;
  saldo: number;
  tasaMensual: number; // e.g. 0.02 para 24% anual
  pagoMinimo: number;
}

/**
 * Ordena deudas para estrategia de pago (§5.4.4):
 * - "bola_de_nieve": menor saldo primero (impulso psicológico)
 * - "avalancha": mayor tasa primero (óptimo matemático de intereses)
 */
export function ordenarDeudasEstrategia(
  deudas: DeudaEstrategia[],
  estrategia: "bola_de_nieve" | "avalancha"
): DeudaEstrategia[] {
  const copia = [...deudas];
  if (estrategia === "bola_de_nieve") {
    return copia.sort((a, b) => a.saldo - b.saldo);
  } else {
    return copia.sort((a, b) => b.tasaMensual - a.tasaMensual);
  }
}
