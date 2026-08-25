import { getAlertasEvaluadas } from "@/lib/queries/alertas";
import { AlertasClient } from "./alertas-client";

/**
 * Centro de alertas.
 *
 * Evalúa al entrar además del trabajo nocturno: hay condiciones que cambian
 * durante el día (pasar del 90% del presupuesto de una categoría) y avisar de
 * eso a la madrugada siguiente llega tarde. `fn_evaluar_alertas` es idempotente.
 */
export default async function AlertasPage() {
  const alertas = await getAlertasEvaluadas().catch(() => []);
  return <AlertasClient alertas={alertas} />;
}
