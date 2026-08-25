import { getMonedasDisponibles } from "@/lib/queries/monedas";
import { getTasasCambio } from "@/lib/queries/tasas-cambio";
import { TasasClient } from "./tasas-client";

export default async function TasasPage() {
  const [monedas, tasas] = await Promise.all([
    getMonedasDisponibles().catch(() => []),
    getTasasCambio().catch(() => []),
  ]);

  return <TasasClient monedas={monedas} tasas={tasas} />;
}
