"use server";

import { createClient } from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/site-url";
import { registroSchema } from "@/lib/validation/auth";

export type RegistroActionState =
  | { ok: true; email: string }
  | { ok: false; error: string }
  | null;

export async function registroAction(
  _prevState: RegistroActionState,
  formData: FormData,
): Promise<RegistroActionState> {
  const parsed = registroSchema.safeParse({
    nombre: formData.get("nombre"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmarPassword: formData.get("confirmarPassword"),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }

  const siteUrl = await getSiteUrl();
  const supabase = await createClient();

  const { error, data } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      // Solo el nombre de la persona (perfil, vía user_metadata -- el
      // esquema no tiene tabla de perfil separada). El nombre del espacio
      // NO se toca aquí: fn_handle_new_user() lo deja en su default
      // ("Mi espacio"), renombrarlo es una feature de Configuración aparte.
      data: { nombre: parsed.data.nombre },
      emailRedirectTo: `${siteUrl}/auth/confirm`,
    },
  });

  if (error) {
    // Supabase devuelve 422/"User already registered" -- se traduce a un
    // mensaje que no confirma ni niega la existencia de la cuenta.
    if (error.message.toLowerCase().includes("already registered")) {
      return { ok: false, error: "Ese correo ya tiene una cuenta. Intenta iniciar sesión." };
    }
    return { ok: false, error: error.message };
  }

  // identities: [] es la señal documentada de Supabase para "el correo ya
  // existía" cuando mailer_autoconfirm=false -- signUp() no devuelve error
  // explícito en ese caso (evita enumeración de correos por diseño).
  if (data.user && data.user.identities && data.user.identities.length === 0) {
    return { ok: false, error: "Ese correo ya tiene una cuenta. Intenta iniciar sesión." };
  }

  return { ok: true, email: parsed.data.email };
}
