import { createClient } from "@supabase/supabase-js";

/**
 * Guarda de servidor.
 *
 * Este módulo construye un cliente con la `service_role`, que se salta la RLS
 * entera. Hasta ahora lo único que impedía importarlo desde un componente de
 * cliente era la convención y el comentario de abajo — y una convención no
 * detiene un `import` escrito por descuido en un archivo `"use client"`.
 *
 * El paquete `server-only` sería el mecanismo idiomático, pero no está
 * instalado y añadir una dependencia para tres líneas no compensa. Esto hace lo
 * mismo: si el módulo acaba en un bundle de navegador, revienta en el arranque
 * con un mensaje que dice exactamente qué pasó, en vez de enviar la clave al
 * cliente en silencio.
 *
 * `typeof window` y no `process.env.NEXT_RUNTIME`: la comprobación tiene que
 * ser cierta en el NAVEGADOR, que es donde importa, y ahí `process` puede ni
 * existir.
 */
if (typeof window !== "undefined") {
  throw new Error(
    "src/lib/supabase/admin.ts se ha cargado en el navegador. Este módulo usa la " +
      "service_role y solo puede importarse desde Server Actions o Route Handlers.",
  );
}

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
