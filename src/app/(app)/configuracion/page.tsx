import { createClient } from "@/lib/supabase/server";
import { ConfiguracionClient } from "./configuracion-client";

/**
 * Configuración — Server Component que carga el perfil real del usuario
 * y lo pasa al componente cliente para mostrar nombre, email e inicial reales.
 */
export default async function ConfiguracionPage() {
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();

  const email = authData.user?.email ?? "";
  const fullName: string = authData.user?.user_metadata?.full_name ?? "";
  const nombre = fullName
    ? fullName.split(" ")[0]
    : email.split("@")[0].charAt(0).toUpperCase() + email.split("@")[0].slice(1);
  const inicial = nombre.charAt(0).toUpperCase();

  return <ConfiguracionClient nombre={nombre} email={email} inicial={inicial} />;
}
