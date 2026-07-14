import { type EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Destino del enlace de confirmación del correo. Soporta los dos patrones
 * que Supabase usa según la plantilla de correo configurada en el proyecto:
 *  - PKCE (?code=...): la plantilla por defecto de este proyecto -- se
 *    confirmó corriendo el flujo real (ver log: /auth/confirm?code=...).
 *  - token_hash + type: el patrón más nuevo recomendado para @supabase/ssr,
 *    por si la plantilla se actualiza más adelante.
 * Cubrir ambos evita que un cambio de plantilla en el dashboard rompa este
 * route sin que el código lo refleje.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = searchParams.get("next") ?? "/dashboard";

  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) redirect(next);
    console.error("[auth/confirm] exchangeCodeForSession:", error.message, error.status);
  } else if (token_hash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash });
    if (!error) redirect(next);
    console.error("[auth/confirm] verifyOtp:", error.message, error.status);
  }

  redirect("/login?error=confirmacion");
}
