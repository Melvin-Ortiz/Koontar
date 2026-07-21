import { getMovimientos } from "@/lib/queries/movimientos";
import { getCuentas } from "@/lib/queries/cuentas";
import { getCategorias } from "@/lib/queries/categorias";
import { getEtiquetasEspacio } from "@/lib/queries/etiquetas";
import { getResumenMes } from "@/lib/queries/resumen";
import { TransaccionesClient } from "./transacciones-client";

export default async function TransaccionesPage() {
  const ahora = new Date();
  const anio = ahora.getFullYear();
  const mes = ahora.getMonth() + 1;

  const [movimientosDB, cuentasDB, categoriasDB, etiquetasMap, resumenDB] = await Promise.all([
    getMovimientos(200).catch(() => []),
    getCuentas().catch(() => []),
    getCategorias().catch(() => []),
    getEtiquetasEspacio().catch(() => ({})),
    getResumenMes(anio, mes).catch(() => null),
  ]);

  return (
    <TransaccionesClient
      movimientosDB={movimientosDB}
      cuentasDB={cuentasDB}
      categoriasDB={categoriasDB}
      etiquetasMap={etiquetasMap}
      resumenDB={resumenDB}
    />
  );
}
