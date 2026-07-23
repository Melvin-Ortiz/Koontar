import { z } from "zod";

/**
 * Schemas de validación Zod para el onboarding.
 * Separado de las Server Actions porque "use server" solo acepta async functions.
 */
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
    // "" y undefined también significan "sin banco" -- solo un UUID real pasa como string.
    bankId: z.preprocess((v) => (v ? v : null), z.string().uuid().nullable()),
  }),
  z.object({
    paso: z.literal("saldo"),
    balanceString: z.string(),
    omitido: z.boolean(),
  }),
]);

export type PasoOnboardingData = z.infer<typeof PasoOnboardingSchema>;
