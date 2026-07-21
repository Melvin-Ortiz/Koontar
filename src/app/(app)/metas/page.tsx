import { getMetas } from "@/lib/queries/metas";
import { MetasClient } from "./metas-client";

export default async function MetasPage() {
  const metasDB = await getMetas().catch(() => []);

  return <MetasClient metasDB={metasDB} />;
}
