import { redirect } from "next/navigation";

/** Ruta heredada de la primera iteración — el destino canónico es /transacciones. */
export default function MovimientosRedirect() {
  redirect("/transacciones");
}
