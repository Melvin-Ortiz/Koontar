"use server";

import { createClient } from "@/lib/supabase/server";
import { getEspacioId } from "@/lib/queries/espacio";
import { sembrarCategoriasIniciales } from "@/app/(app)/configuracion/actions";
import { numericStringToDinero, dineroToNumericString } from "@/lib/money";
import { z } from "zod";

export interface BancoItem {
  id: string;
  country_code: string;
  nombre: string;
  nombre_corto: string | null;
  tipo: string;
}

/** Obtiene el catálogo de bancos filtrado por país */
export async function getBancosPorPais(countryCode: string = "DO"): Promise<BancoItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bancos_catalogo")
    .select("id,country_code,nombre,nombre_corto,tipo")
    .eq("country_code", countryCode.toUpperCase())
    .eq("activo", true)
    .order("orden", { ascending: true });

  if (error) {
    console.error("Error getBancosPorPais:", error.message);
    return [];
  }
  return data ?? [];
}

/** Schema de validación Zod discriminado por paso del wizard de onboarding */
export const PasoOnboardingSchema = z.discriminatedUnion("paso", [
  z.object({
    paso: z.literal("nombre"),
    nombre: z.string().min(3, "El nombre debe tener al menos 3 caracteres").max(60),
  }),
  z.object({
    paso: z.literal("pais"),
    countryCode: z.string().length(2),
    countryName: z.string(),
    currencyCode: z.string().length(3),
    currencySymbol: z.string(),
  }),
  z.object({
    paso: z.literal("frecuencia"),
    incomeFrequency: z.enum(["weekly", "biweekly", "monthly", "variable", "other"]),
  }),
  z.object({
    paso: z.literal("cuenta"),
    accountType: z.string(),
    accountName: z.string().min(1).max(60),
    bankName: z.string().nullable(),
  }),
  z.object({
    paso: z.literal("saldo"),
    balanceString: z.string(),
    omitido: z.boolean(),
  }),
]);

export type PasoOnboardingInput = z.infer<typeof PasoOnboardingSchema>;

/**
 * Guarda el paso actual del onboarding en Supabase en tiempo real.
 * Actualiza la tabla `espacios` y la tabla de persistencia `onboarding_progress`.
 */
export async function guardarPasoOnboarding(input: PasoOnboardingInput): Promise<{ ok: boolean; error?: string; cuentaId?: string }> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay espacio activo para el usuario." };

  try {
    const validated = PasoOnboardingSchema.parse(input);

    if (validated.paso === "nombre") {
      const { error } = await supabase
        .from("espacios")
        .update({
          nombre: validated.nombre,
          onboarding_screen: "nombre",
          updated_at: new Date().toISOString(),
        })
        .eq("id", espacioId);

      if (error) return { ok: false, error: error.message };
    } else if (validated.paso === "pais") {
      const { error } = await supabase
        .from("espacios")
        .update({
          country_code: validated.countryCode,
          country_name: validated.countryName,
          currency_code: validated.currencyCode,
          currency_symbol: validated.currencySymbol,
          onboarding_screen: "pais",
          updated_at: new Date().toISOString(),
        })
        .eq("id", espacioId);

      if (error) return { ok: false, error: error.message };

      // Automáticamente sembrar el catálogo de categorías si está vacío
      await sembrarCategoriasIniciales().catch((e) => console.warn("Sembrado automático:", e));
    } else if (validated.paso === "frecuencia") {
      const { error } = await supabase
        .from("espacios")
        .update({
          income_frequency: validated.incomeFrequency,
          forecast_cycle: validated.incomeFrequency === "weekly" ? "weekly" : validated.incomeFrequency === "monthly" ? "monthly" : "biweekly",
          onboarding_screen: "frecuencia",
          updated_at: new Date().toISOString(),
        })
        .eq("id", espacioId);

      if (error) return { ok: false, error: error.message };
    } else if (validated.paso === "cuenta") {
      // Crear la primera cuenta real del usuario en la tabla `cuentas`
      const { data: cuentaExistente } = await supabase
        .from("cuentas")
        .select("id")
        .eq("espacio_id", espacioId)
        .eq("estado", "activo")
        .maybeSingle();

      let cuentaId = cuentaExistente?.id;

      if (!cuentaId) {
        // Obtener ID de moneda
        const { data: monedaData } = await supabase
          .from("monedas")
          .select("id")
          .eq("codigo_iso", "DOP")
          .maybeSingle();

        const { data: nuevaCuenta, error: eCuenta } = await supabase
          .from("cuentas")
          .insert({
            espacio_id: espacioId,
            nombre: validated.accountName,
            tipo: validated.accountType,
            saldo_actual: 0,
            moneda_id: monedaData?.id,
            banco: validated.bankName,
            color: "chart-1",
            icono: validated.accountType === "efectivo" ? "Banknote" : validated.accountType === "billetera_digital" ? "Smartphone" : "Landmark",
          })
          .select("id")
          .single();

        if (eCuenta) return { ok: false, error: eCuenta.message };
        cuentaId = nuevaCuenta.id;
      }

      await supabase
        .from("espacios")
        .update({
          onboarding_screen: "cuenta",
          updated_at: new Date().toISOString(),
        })
        .eq("id", espacioId);

      return { ok: true, cuentaId };
    } else if (validated.paso === "saldo") {
      let saldoNumeric = "0.00";
      if (!validated.omitido && validated.balanceString.trim() !== "") {
        const d = numericStringToDinero(validated.balanceString, "DOP");
        saldoNumeric = dineroToNumericString(d);
      }

      // Actualizar el saldo de la primera cuenta activa del espacio
      const { data: cuenta } = await supabase
        .from("cuentas")
        .select("id")
        .eq("espacio_id", espacioId)
        .eq("estado", "activo")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();

      if (cuenta) {
        await supabase
          .from("cuentas")
          .update({ saldo_actual: saldoNumeric })
          .eq("id", cuenta.id);
      }

      await supabase
        .from("espacios")
        .update({
          onboarding_screen: "saldo",
          updated_at: new Date().toISOString(),
        })
        .eq("id", espacioId);
    }

    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err.message ?? "Error de validación" };
  }
}

/** Finaliza el wizard y marca el onboarding como completado */
export async function finalizarOnboarding(): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay espacio activo." };

  const { error } = await supabase
    .from("espacios")
    .update({
      onboarding_completed: true,
      onboarding_completed_at: new Date().toISOString(),
      onboarding_screen: "done",
    })
    .eq("id", espacioId);

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** Registra la primera victoria del usuario (ej: primer movimiento guardado) */
export async function registrarPrimeraVictoria(tipoAccion: string): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false };

  await supabase
    .from("espacios")
    .update({
      first_action_completed: true,
      first_action_date: new Date().toISOString(),
      first_action_type: tipoAccion,
    })
    .eq("id", espacioId);

  return { ok: true };
}
