import { createClient } from "@/lib/supabase/server";

/**
 * Id del espacio del usuario autenticado. La RLS ya restringe `espacios` a los
 * del usuario, así que basta tomar el primero (en el MVP hay uno por usuario).
 * Devuelve null si no hay sesión o el usuario aún no tiene espacio.
 */
export async function getEspacioId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("espacios")
    .select("id")
    .eq("estado", "activo")
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}
