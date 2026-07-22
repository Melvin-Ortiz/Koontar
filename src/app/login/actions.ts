"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loginSchema } from "@/lib/validation/auth";
import { isOnboardingCompletado } from "@/lib/queries/onboarding";

export type LoginActionState = { error: string } | null;

export async function loginAction(
  _prevState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    // Supabase no distingue "no existe" de "contraseña incorrecta" a
    // propósito (evita enumeración de correos) -- el mensaje se mantiene
    // igual de genérico aquí.
    return { error: "Correo o contraseña incorrectos" };
  }

  const completado = await isOnboardingCompletado();
  redirect(completado ? "/dashboard" : "/onboarding");
}

/**
 * Solicita el restablecimiento de contraseña enviando un correo al usuario.
 */
export async function recuperarPasswordAction(
  email: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!email || !email.includes("@")) {
    return { ok: false, error: "Ingresa un correo electrónico válido." };
  }

  const { getSiteUrl } = await import("@/lib/site-url");
  const siteUrl = await getSiteUrl();
  const supabase = await createClient();

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    // Pasa primero por /auth/confirm: intercambia el ?code= por una sesión
    // (vía cookies, server-side) antes de llegar al formulario de nueva
    // contraseña -- si el link fuera directo a recuperar-password, el
    // código PKCE nunca se consumiría y updateUser() fallaría sin sesión.
    redirectTo: `${siteUrl}/auth/confirm?next=/auth/recuperar-password`,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  return { ok: true };
}

/**
 * Establece la nueva contraseña del usuario autenticado tras seguir el enlace de correo.
 */
export async function actualizarPasswordAction(
  nuevaPassword: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!nuevaPassword || nuevaPassword.length < 6) {
    return { ok: false, error: "La contraseña debe tener al menos 6 caracteres." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: nuevaPassword });

  if (error) {
    return { ok: false, error: error.message };
  }

  return { ok: true };
}

