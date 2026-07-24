import { getMovimientos, getPeriodosCerrados, getLibroMovimientos, getMovimientosAnulados } from "@/lib/queries/movimientos";
import { getCuentas } from "@/lib/queries/cuentas";
import { getCategorias } from "@/lib/queries/categorias";
import { getEtiquetasEspacio } from "@/lib/queries/etiquetas";
import { getResumenMes } from "@/lib/queries/resumen";
import { TransaccionesClient } from "./transacciones-client";

// Tope de movimientos recientes cargados en esta vista (no es paginación
// completa todavía -- Fase 5). Configurable acá, no repetido inline.
const LIMITE_MOVIMIENTOS_RECIENTES = 200;

export default async function TransaccionesPage() {
  const ahora = new Date();
  const anio = ahora.getFullYear();
  const mes = ahora.getMonth() + 1;

  // movimientos/cuentas/resumen son el contenido principal de la página: si
  // fallan, deben propagar al error boundary de la ruta (no disfrazarse de
  // "0 movimientos" -- eso sería mostrarle al usuario un dato falso sobre su
  // dinero). categorías/etiquetas son enriquecimiento visual: su fallo no
  // debe tumbar la lista de movimientos.
  const [movimientosDB, cuentasDB, resumenDB, categoriasDB, etiquetasMap, periodosCerrados, libroMovimientosDB, movimientosAnuladosDB] =
    await Promise.all([
      getMovimientos(LIMITE_MOVIMIENTOS_RECIENTES),
      getCuentas(),
      getResumenMes(anio, mes),
      // incluirArchivadas: un movimiento histórico puede apuntar a una
      // categoría ya archivada -- debe seguir siendo legible, no mostrar
      // "Sin categoría" solo porque se archivó después.
      getCategorias({ incluirArchivadas: true }).catch(() => []),
      getEtiquetasEspacio().catch(() => ({})),
      getPeriodosCerrados().catch(() => []),
      // Libro de movimientos (Modo Avanzado, 5.8.5): enriquecimiento visual, no
      // el contenido principal de la página -- su fallo no debe tumbar la lista.
      getLibroMovimientos().catch(() => []),
      getMovimientosAnulados().catch(() => []),
    ]);

  return (
    <TransaccionesClient
      movimientosDB={movimientosDB}
      cuentasDB={cuentasDB}
      categoriasDB={categoriasDB}
      etiquetasMap={etiquetasMap}
      resumenDB={resumenDB}
      periodosCerrados={periodosCerrados}
      libroMovimientosDB={libroMovimientosDB}
      movimientosAnuladosDB={movimientosAnuladosDB}
    />
  );
}
