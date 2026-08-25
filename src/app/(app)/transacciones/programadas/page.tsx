import {
  getPlantillasRecurrentes,
  generarRecurrentesPendientes,
  getProximasOcurrencias,
} from "@/lib/queries/recurrentes";
import { getCategorias } from "@/lib/queries/categorias";
import { getCuentas } from "@/lib/queries/cuentas";
import { ProgramadasClient } from "./programadas-client";

/**
 * Transacciones programadas.
 *
 * Antes de listar nada se generan las ocurrencias vencidas del espacio: una
 * plantilla automática que venció ayer debe aparecer ya registrada al entrar,
 * sin esperar al trabajo nocturno de pg_cron. La generación es idempotente
 * (avanza `proxima_fecha`), así que entrar dos veces no duplica nada.
 */
export default async function ProgramadasPage() {
  await generarRecurrentesPendientes().catch(() => 0);

  const [plantillas, categorias, cuentas] = await Promise.all([
    getPlantillasRecurrentes().catch(() => []),
    getCategorias().catch(() => []),
    getCuentas().catch(() => []),
  ]);

  // Las fechas futuras las proyecta SQL, una llamada por plantilla activa. Se
  // resuelven en paralelo: en serie, veinte plantillas serían veinte viajes
  // encadenados a la base.
  const ocurrencias = Object.fromEntries(
    await Promise.all(
      plantillas
        .filter((p) => p.activa)
        .map(
          async (p) => [p.id, await getProximasOcurrencias(p.id, 4)] as const,
        ),
    ),
  );

  return (
    <ProgramadasClient
      plantillas={plantillas}
      ocurrencias={ocurrencias}
      categoriasDB={categorias}
      cuentasDB={cuentas}
    />
  );
}
