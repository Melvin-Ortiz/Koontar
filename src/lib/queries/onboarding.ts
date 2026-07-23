"use server";

import { createClient } from "@/lib/supabase/server";
import { getEspacioId } from "./espacio";
import { PasoOnboardingSchema } from "@/lib/schemas/onboarding";
import type { PasoOnboardingData } from "@/lib/schemas/onboarding";
import { numericStringToDinero, dineroToNumericString } from "@/lib/money";
import { sembrarCategoriasIniciales } from "@/app/(app)/configuracion/actions";

/**
 * Guarda el paso actual del onboarding de forma incremental.
 * Ref: implementation_plan_onboarding_v2.md (Sección 9)
 */
export async function guardarPasoOnboarding(data: PasoOnboardingData) {
  const supabase = await createClient();
  const parsed = PasoOnboardingSchema.safeParse(data);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos de onboarding inválidos" };
  }
  const validated = parsed.data;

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

  await supabase.from("onboarding_progress").upsert(
    {
      espacio_id: espacioId,
      current_screen: validated.paso,
      completed_screens: Array.from(completed),
      last_updated: new Date().toISOString(),
    },
    { onConflict: "espacio_id" }
  );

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
 * Finaliza el onboarding inicial vía RPC atómica.
 * Usa Dinero.js para el saldo — nunca parseFloat().
 * Ref: implementation_plan_onboarding_v2.md (§9 y §16 criterio de rechazo)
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

  // Sembrar categorías padre + subcategorías del espacio — idempotente, no
  // bloquea el onboarding si falla. sembrar_subcategorias_espacio hace JOIN
  // contra las categorías padre del espacio por nombre: si nunca se llama
  // sembrarCategoriasIniciales() primero, ese JOIN no encuentra nada y la
  // función no inserta ninguna subcategoría (0 filas, sin error) -- así
  // quedaban en 0 categorías todos los espacios reales hasta este fix.
  // Ref: 20260722000000_subcategorias_default.sql y PENDIENTES.md §Deuda Técnica #1
  try {
    await sembrarCategoriasIniciales();
    await supabase.rpc("sembrar_subcategorias_espacio", { p_espacio_id: espacioId });
  } catch {
    /* Fallo silencioso: las categorías se pueden sembrar después desde
       Configuración/Categorías si esto falla por cualquier motivo. */
  }

  return { ok: true, data };
}

/**
 * Motor de selección de primera misión basado en reglas parametrizables.
 * Ref: implementation_plan_onboarding_v2.md (Sección 6.2)
 */
export async function obtenerMisionAsignada(): Promise<{ titulo: string; descripcion: string; actionType: string }> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();

  if (!espacioId) {
    return {
      titulo: "Registra tu primer movimiento",
      descripcion: "Para empezar a ver tus finanzas en tiempo real, registra tu primer ingreso o gasto.",
      actionType: "movement",
    };
  }

  const [cuentaResult, espacioResult] = await Promise.all([
    supabase.from("cuentas").select("saldo_actual").eq("espacio_id", espacioId).eq("es_principal", true).maybeSingle(),
    supabase.from("espacios").select("income_frequency").eq("id", espacioId).maybeSingle(),
  ]);

  const saldo = Number(cuentaResult.data?.saldo_actual ?? 0);
  const incomeFrequency = espacioResult.data?.income_frequency;

  if (saldo > 0) {
    return {
      titulo: "Registra tu primer gasto",
      descripcion: "Tu cuenta principal ya tiene saldo inicial. Registra tu primer consumo para comenzar el seguimiento.",
      actionType: "expense",
    };
  }

  if (incomeFrequency === "biweekly" || incomeFrequency === "monthly") {
    return {
      titulo: "Registra tu primer ingreso del período",
      descripcion: "Registra el pago de tu quincena o mes para proyectar tu disponibilidad de dinero.",
      actionType: "income",
    };
  }

  return {
    titulo: "Registra tu primer movimiento",
    descripcion: "Para empezar a ver tus finanzas en tiempo real, registra tu primer ingreso o gasto.",
    actionType: "movement",
  };
}

/**
 * Registra la Primera Victoria cuando el usuario realiza su primer movimiento o acción.
 * Ref: implementation_plan_onboarding_v2.md (Sección 6.3)
 */
export async function registrarPrimeraVictoriaAction(actionType: string = "movement") {
  const supabase = await createClient();
  const espacioId = await getEspacioId();

  if (!espacioId) return { ok: false };

  const { error } = await supabase
    .from("espacios")
    .update({
      first_action_completed: true,
      first_action_date: new Date().toISOString(),
      first_action_type: actionType,
    })
    .eq("id", espacioId);

  return { ok: !error };
}

/**
 * Descarta un banner de recomendación por N días (dismissed_until).
 * Default: 7 días — parámetro editable.
 * Ref: implementation_plan_onboarding_v2.md (Sección 4.3 y 5.2)
 */
export async function dismissBannerAction(ruleId: string, category: string, dias: number = 7) {
  const supabase = await createClient();
  const espacioId = await getEspacioId();

  if (!espacioId) return { ok: false };

  const dismissedUntil = new Date();
  dismissedUntil.setDate(dismissedUntil.getDate() + dias);

  const { error } = await supabase.from("recomendaciones").upsert({
    espacio_id: espacioId,
    rule_id: ruleId,
    rule_version: "1.0",
    category,
    priority: 1,
    reason_template: "Descartado temporalmente por el usuario",
    variables: {},
    status: "dismissed",
    dismissed_at: new Date().toISOString(),
    dismissed_until: dismissedUntil.toISOString(),
  });

  return { ok: !error };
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
