import { getReglasAlerta } from "@/lib/queries/reglas-alerta";
import { ReglasClient } from "./reglas-client";

/**
 * Reglas de alerta (§5.13).
 *
 * La pantalla que `DESIGN-produccion-v3.md` §2.3 destrabó: mientras el
 * evaluador tenía las condiciones cableadas en SQL no había nada que editar,
 * y por eso `reglas_alerta` llevaba una fase entera con cero filas.
 */
export default async function ReglasAlertaPage() {
  // Sin `.catch(() => [])` a propósito. Tragarse el error convertía un embed
  // roto, una sesión caducada o una migración sin aplicar en la MISMA pantalla
  // que un espacio recién creado —"todavía no hay reglas, abre la bandeja de
  // avisos"—, y ese consejo era imposible de seguir porque `getReglasAlerta` ya
  // había llamado al evaluador por su cuenta. Un fallo de lectura tiene que
  // llegar a `(app)/error.tsx`, que existe justo para esto.
  const reglas = await getReglasAlerta();
  return <ReglasClient reglas={reglas} />;
}
