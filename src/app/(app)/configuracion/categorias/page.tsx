import { getCategorias } from "@/lib/queries/categorias";
import { getEtiquetasEspacio } from "@/lib/queries/etiquetas";
import { CategoriasClient } from "./categorias-client";

export default async function CategoriasPage() {
  const [categoriasDB, etiquetasMapInicial] = await Promise.all([
    getCategorias({ incluirArchivadas: true }).catch(() => []),
    getEtiquetasEspacio().catch(() => ({})),
  ]);

  return (
    <CategoriasClient
      categoriasDB={categoriasDB}
      etiquetasMapInicial={etiquetasMapInicial}
    />
  );
}
