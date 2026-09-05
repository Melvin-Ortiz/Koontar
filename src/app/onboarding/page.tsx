import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getEspacioId } from "@/lib/queries/espacio";
import { OnboardingWizard } from "./onboarding-wizard";

const SCREEN_INDEX: Record<string, 1 | 2 | 3 | 4 | 5 | 6 | 7> = {
  welcome: 1,
  nombre: 2,
  pais: 3,
  frecuencia: 4,
  cuenta: 5,
  saldo: 6,
  transicion: 7,
};

/**
 * Página de onboarding — Server Component.
 * Lee onboarding_progress y los campos del espacio para hidratar el wizard
 * en la pantalla correcta cuando el usuario regresa tras cerrar el navegador.
 * Criterio §16 / Criterio 5.
 */
export default async function OnboardingPage() {
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();

  if (!authData.user) {
    redirect("/login");
  }

  const espacioId = await getEspacioId();

  // Si ya hay espacio, verificar si el onboarding está completo
  if (espacioId) {
    const { data: espacio } = await supabase
      .from("espacios")
      .select(
        "nombre, onboarding_completed, country_code, country_name, locale, timezone, currency_code, currency_symbol, income_frequency"
      )
      .eq("id", espacioId)
      .maybeSingle();

    if (espacio?.onboarding_completed) {
      redirect("/dashboard");
    }

    // Recuperar la pantalla en la que se quedó
    const { data: progress } = await supabase
      .from("onboarding_progress")
      .select("current_screen, completed_screens")
      .eq("espacio_id", espacioId)
      .maybeSingle();

    const currentScreen = SCREEN_INDEX[progress?.current_screen ?? "welcome"] ?? 1;

    // Pasar estado persistido al wizard para reanudar (Criterio 5 §16)
    const initialData = {
      currentScreen,
      espacioId,
      nombre: espacio?.nombre ?? "Mis finanzas personales",
      countryCode: espacio?.country_code ?? "DO",
      countryName: espacio?.country_name ?? "República Dominicana",
      locale: espacio?.locale ?? "es-DO",
      timezone: espacio?.timezone ?? "America/Santo_Domingo",
      currencyCode: espacio?.currency_code ?? "DOP",
      currencySymbol: espacio?.currency_symbol ?? "RD$",
      incomeFrequency: espacio?.income_frequency ?? "biweekly",
    };

    return <OnboardingWizard initialData={initialData} />;
  }

  // Nuevo usuario — arrancar desde pantalla 1
  return <OnboardingWizard />;
}
