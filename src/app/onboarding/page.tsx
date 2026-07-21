import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getEspacioId } from "@/lib/queries/espacio";
import { OnboardingWizard } from "./onboarding-wizard";

export default async function OnboardingPage() {
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();

  if (!authData.user) {
    redirect("/login");
  }

  const espacioId = await getEspacioId();
  if (espacioId) {
    const { data: espacio } = await supabase
      .from("espacios")
      .select("onboarding_completed")
      .eq("id", espacioId)
      .maybeSingle();

    if (espacio?.onboarding_completed) {
      redirect("/dashboard");
    }
  }

  return <OnboardingWizard />;
}
