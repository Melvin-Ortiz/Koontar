import {
  numericStringToDinero,
  sumarMontos,
  restarMontos,
  dineroToNumericString,
  ceroMonto,
} from "./money";
import type { CodigoMoneda } from "./format";

/**
 * Presupuesto Base Cero (§5.2.1): el contador "Por asignar".
 *
 * ── Qué es y por qué es un contador y no una pantalla ────────────────────
 *
 * ZBB no es una metodología aparte con su propio motor: es una LECTURA del
 * mismo presupuesto. La regla del proyecto ("un motor de presupuesto, no
 * cinco") lo exige, y el documento maestro lo describe igual — §5.2.1 dice
 * literalmente "modo asignación total. La pantalla de presupuesto muestra un
 * contador **Por asignar: RD$X** que debe llegar a 0".
 *
 * Así que esto no crea tablas ni pantallas: toma el ingreso del periodo y las
 * asignaciones que ya existen, y responde una pregunta.
 *
 * ── Por qué la validación es suave ───────────────────────────────────────
 *
 * El documento es explícito: "validación suave (advertencia, no bloqueo)".
 * Bloquear guardar un presupuesto hasta que cuadre a cero convertiría una
 * disciplina útil en una pelea con el formulario, y el usuario acabaría
 * inventándose una línea de "varios" para que le dejara seguir — que es
 * exactamente el gasto fantasma que ZBB existe para eliminar.
 */

export type EstadoZbb = "equilibrado" | "sin_asignar" | "sobreasignado";

export interface AsignacionZbb {
  /** Ingreso del periodo, string NUMERIC exacto. */
  ingresoPeriodo: string;
  /** Suma de todas las asignaciones, string NUMERIC exacto. */
  totalAsignado: string;
  /** Ingreso − asignado. Negativo si se asignó de más. */
  porAsignar: string;
  estado: EstadoZbb;
  /** Qué se le dice al usuario. Nunca un número suelto sin explicación. */
  mensaje: string;
  /**
   * Porcentaje del ingreso ya asignado, para la barra de progreso. Puede pasar
   * de 100 cuando se asigna de más — no se recorta, porque ver "112%" es
   * justo la señal que el usuario necesita.
   */
  porcentajeAsignado: number;
}

/**
 * Cuánto del ingreso del periodo queda sin asignar.
 *
 * La aritmética va entera en Dinero.js: sumar veinte asignaciones en `number`
 * y restarlas del ingreso produce el clásico `0.00000000004` que haría que el
 * contador nunca llegue a cero y el usuario persiga un céntimo fantasma.
 */
export function calcularPorAsignar(
  ingresoPeriodo: string,
  asignaciones: string[],
  moneda: CodigoMoneda = "DOP",
): AsignacionZbb {
  const ingresoD = numericStringToDinero(ingresoPeriodo, moneda);
  const asignadoD = asignaciones.length
    ? sumarMontos(asignaciones.map((a) => numericStringToDinero(a, moneda)))
    : ceroMonto(moneda);

  const porAsignarD = restarMontos(ingresoD, asignadoD);

  // Se comparan enteros de unidades menores (centavos), no strings ni floats:
  // "0.00" y "-0.00" son el mismo número y distinto texto.
  const centavosIngreso = ingresoD.toJSON().amount;
  const centavosAsignado = asignadoD.toJSON().amount;
  const centavosRestantes = porAsignarD.toJSON().amount;

  const estado: EstadoZbb =
    centavosRestantes === 0 ? "equilibrado" : centavosRestantes > 0 ? "sin_asignar" : "sobreasignado";

  const porcentajeAsignado =
    centavosIngreso > 0 ? Math.round((centavosAsignado / centavosIngreso) * 100) : 0;

  return {
    ingresoPeriodo: dineroToNumericString(ingresoD),
    totalAsignado: dineroToNumericString(asignadoD),
    porAsignar: dineroToNumericString(porAsignarD),
    estado,
    porcentajeAsignado,
    mensaje: mensajeZbb(estado, centavosIngreso),
  };
}

function mensajeZbb(estado: EstadoZbb, centavosIngreso: number): string {
  // Sin ingreso registrado el contador no significa nada: "te sobran RD$0" es
  // técnicamente cierto y completamente inútil. Se dice lo que falta.
  if (centavosIngreso === 0) {
    return "Registra el ingreso del mes para repartirlo.";
  }

  switch (estado) {
    case "equilibrado":
      return "Cada peso tiene un trabajo asignado.";
    case "sin_asignar":
      return "Te queda dinero sin asignar. En base cero, hasta el ahorro es una asignación.";
    case "sobreasignado":
      return "Asignaste más de lo que entra. Algo va a tener que ceder.";
  }
}
