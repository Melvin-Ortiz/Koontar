import { headers } from "next/headers";

/**
 * Origen público del sitio, para construir `emailRedirectTo`. Se lee del
 * host de la request en vez de hardcodear localhost:3000 -- así el mismo
 * código funciona en local y tras un deploy sin variables de entorno nuevas.
 */
export async function getSiteUrl(): Promise<string> {
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
