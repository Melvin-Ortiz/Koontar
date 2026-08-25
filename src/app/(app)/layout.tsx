import type { ReactNode } from "react";
import { DensityProvider } from "@/components/providers/density-provider";
import { AppShell } from "@/components/layout/app-shell";
import { getCuentas } from "@/lib/queries/cuentas";
import { getCategorias } from "@/lib/queries/categorias";
import { getTarjetas } from "@/lib/queries/tarjetas";
import { getDeudas } from "@/lib/queries/deudas";
import { getEtiquetasEspacio } from "@/lib/queries/etiquetas";
import { contarAlertasNoLeidas } from "@/lib/queries/alertas";
import { createClient } from "@/lib/supabase/server";

/**
 * Layout raíz de la app autenticada.
 * Se ejecuta como Server Component: puede awaitar queries de Supabase.
 * Los datos necesarios para RegistrarSheet (cuentas, categorías, tarjetas,
 * etiquetas) se cargan aquí en paralelo y se pasan al AppShell client.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  // Perfil del usuario autenticado
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  const email = authData.user?.email ?? "";
  const fullName: string = authData.user?.user_metadata?.nombre ?? "";
  const nombre = fullName
    ? fullName.split(" ")[0]
    : email.split("@")[0].charAt(0).toUpperCase() + email.split("@")[0].slice(1);
  const inicial = nombre.charAt(0).toUpperCase();
  const perfil = { nombre, email, inicial };

  // Carga paralela — si alguna falla (espacio sin configurar) devuelve []
  const [cuentas, categorias, tarjetas, deudas, etiquetasMap, alertasNoLeidas] =
    await Promise.all([
      getCuentas().catch(() => []),
      getCategorias().catch(() => []),
      getTarjetas().catch(() => []),
      getDeudas().catch(() => []),
      getEtiquetasEspacio().catch(() => ({})),
      contarAlertasNoLeidas().catch(() => 0),
    ]);

  return (
    <DensityProvider>
      <AppShell
        cuentas={cuentas}
        categorias={categorias}
        tarjetas={tarjetas}
        deudas={deudas}
        etiquetasMap={etiquetasMap}
        perfil={perfil}
        alertasNoLeidas={alertasNoLeidas}
      >
        {children}
      </AppShell>
    </DensityProvider>
  );
}
