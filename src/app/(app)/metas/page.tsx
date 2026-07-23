import { getMetas } from "@/lib/queries/metas";
import { MetasClient } from "./metas-client";

export default async function MetasPage() {
  // Contenido principal: si falla, propaga al error boundary de la ruta.
  const metasDB = await getMetas();

  return <MetasClient metasDB={metasDB} />;
}
