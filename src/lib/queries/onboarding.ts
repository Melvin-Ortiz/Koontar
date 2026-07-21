"use server";

import { createClient } from "@/lib/supabase/server";
import { getEspacioId } from "./espacio";
import { z } from "zod";
import { numericStringToDinero, dineroToNumericString } from "@/lib/money";

export const PasoOnboardingSchema = z.discriminatedUnion("paso", [
  z.object({
    paso: z.literal("nombre"),
    nombre: z.string().min(3).max(60),
  }),
  z.object({
    paso: z.literal("pais"),
    countryCode: z.string().length(2),
    countryName: z.string(),
    locale: z.string(),
    timezone: z.string(),
    currencyCode: z.string().length(3),
    currencySymbol: z.string(),
  }),
  z.object({
    paso: z.literal("frecuencia"),
    incomeFrequency: z.enum(["weekly", "biweekly", "monthly", "variable", "other"]),
  }),
  z.object({
    paso: z.literal("cuenta"),
    accountType: z.enum(["bank", "cash", "digital_wallet", "prepaid_card", "other"]),
    accountName: z.string().min(1).max(60),
    bankId: z.string().uuid().nullable(),
  }),
  z.object({
    paso: z.literal("saldo"),
    balanceString: z.string(),
    omitido: z.boolean(),
  }),
]);

/**
 * Guarda el paso actual del onboarding de forma incremental.
 * Ref: implementation_plan_onboarding_v2.md (Sección 9)
 */
export async function guardarPasoOnboarding(data: z.infer<typeof PasoOnboardingSchema>) {
  const supabase = await createClient();
  const validated = PasoOnboardingSchema.parse(data);

  let espacioId = await getEspacioId();

  if (!espacioId) {
    if (validated.paso === "nombre") {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return { ok: false, error: "Usuario no autenticado" };

      // Crear espacio inicial
      const { data: newEspacio, error: createError } = await supabase
        .from("espacios")
        .insert({
          nombre: validated.nombre,
          onboarding_screen: "nombre",
          onboarding_chapter: "I",
        })
        .select("id")
        .single();

      if (createError || !newEspacio) return { ok: false, error: createError?.message || "Error al crear espacio" };

      espacioId = newEspacio.id;

      // Vincular miembro owner
      await supabase.from("espacio_miembros").insert({
        espacio_id: espacioId,
        user_id: userData.user.id,
        rol: "propietario",
      });

      // Crear onboarding_progress
      await supabase.from("onboarding_progress").insert({
        espacio_id: espacioId,
        current_screen: "nombre",
        completed_screens: ["welcome", "nombre"],
      });

      return { ok: true, espacioId };
    }
    return { ok: false, error: "Espacio no inicializado" };
  }

  // Actualizar espacios y onboarding_progress según paso
  if (validated.paso === "nombre") {
    await supabase.from("espacios").update({ nombre: validated.nombre, onboarding_screen: "nombre" }).eq("id", espacioId);
  } else if (validated.paso === "pais") {
    await supabase.from("espacios").update({
      country_code: validated.countryCode,
      country_name: validated.countryName,
      locale: validated.locale,
      timezone: validated.timezone,
      currency_code: validated.currencyCode,
      currency_symbol: validated.currencySymbol,
      banks_catalog_region: validated.countryCode,
      onboarding_screen: "pais",
    }).eq("id", espacioId);
  } else if (validated.paso === "frecuencia") {
    await supabase.from("espacios").update({
      income_frequency: validated.incomeFrequency,
      forecast_cycle: validated.incomeFrequency === "weekly" ? "weekly" : validated.incomeFrequency === "monthly" ? "monthly" : "biweekly",
      onboarding_screen: "frecuencia",
    }).eq("id", espacioId);
  } else if (validated.paso === "cuenta") {
    await supabase.from("espacios").update({ onboarding_screen: "cuenta" }).eq("id", espacioId);
  } else if (validated.paso === "saldo") {
    await supabase.from("espacios").update({ onboarding_screen: "saldo" }).eq("id", espacioId);
  }

  // Actualizar tabla onboarding_progress
  const { data: progress } = await supabase.from("onboarding_progress").select("completed_screens").eq("espacio_id", espacioId).single();
  const completed = new Set(progress?.completed_screens || []);
  completed.add(validated.paso);

  await supabase.from("onboarding_progress").upsert({
    espacio_id: espacioId,
    current_screen: validated.paso,
    completed_screens: Array.from(completed),
    last_updated: new Date().toISOString(),
  });

  return { ok: true, espacioId };
}

/**
 * Obtener bancos para el catálogo filtrados por país
 */
export async function getBancosPorPais(countryCode: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("bancos_catalogo")
    .select("id, nombre, nombre_corto, tipo")
    .eq("country_code", countryCode)
    .eq("activo", true)
    .order("orden", { ascending: true });

  return data || [];
}

/**
 * Finaliza el onboarding inicial vía RPC atómica
 */
export async function finalizarOnboardingAction(payload: {
  countryCode: string;
  countryName: string;
  locale: string;
  timezone: string;
  currencyCode: string;
  incomeFrequency: string;
  accountType: string;
  accountName: string;
  bankId: string | null;
  balanceString: string;
}) {
  const supabase = await createClient();
  const espacioId = await getEspacioId();

  if (!espacioId) return { ok: false, error: "Espacio no encontrado" };

  // Usar Dinero.js para manejar el monto del saldo sin float de JS
  const dineroMonto = numericStringToDinero(payload.balanceString || "0", payload.currencyCode || "DOP");
  const numericVal = Number(dineroToNumericString(dineroMonto));

  const { data, error } = await supabase.rpc("completar_onboarding_inicial", {
    p_espacio_id: espacioId,
    p_country_code: payload.countryCode,
    p_country_name: payload.countryName,
    p_locale: payload.locale,
    p_timezone: payload.timezone,
    p_currency_code: payload.currencyCode,
    p_income_frequency: payload.incomeFrequency,
    p_account_type: payload.accountType,
    p_account_name: payload.accountName,
    p_bank_id: payload.bankId,
    p_initial_balance: numericVal,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  // Marcar onboarding_progress terminado
  await supabase.from("onboarding_progress").update({
    finished: true,
    last_updated: new Date().toISOString(),
  }).eq("espacio_id", espacioId);

  return { ok: true, data };
}

/**
 * Verifica si el usuario ha completado el onboarding
 */
export async function isOnboardingCompletado(): Promise<boolean> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return false;

  const { data } = await supabase
    .from("espacios")
    .select("onboarding_completed")
    .eq("id", espacioId)
    .maybeSingle();

  return data?.onboarding_completed ?? false;
}
