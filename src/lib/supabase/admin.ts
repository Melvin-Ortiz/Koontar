import { createClient } from "@supabase/supabase-js";

/**
 * Cliente de Supabase con service_role key — SOLO para uso en Server Actions y
 * Route Handlers del servidor. NUNCA exportar ni usar en código de cliente.
 *
 * Capacidades extra respecto al cliente normal:
 * - Bypassea Row Level Security (RLS) cuando sea necesario
 * - Accede a auth.admin.* (createUser, deleteUser, listUsers)
 *
 * Requiere SUPABASE_SERVICE_ROLE_KEY en las variables de entorno del servidor.
 * En Vercel: Settings → Environment Variables → agregar SUPABASE_SERVICE_ROLE_KEY
 */
export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "Variables de entorno faltantes: NEXT_PUBLIC_SUPABASE_URL y/o SUPABASE_SERVICE_ROLE_KEY. " +
        "Agrégalas en Vercel → Settings → Environment Variables."
    );
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
