import type { ReactNode } from "react";
import { DensityProvider } from "@/components/providers/density-provider";
import { AppShell } from "@/components/layout/app-shell";
import { getCuentas } from "@/lib/queries/cuentas";
import { getCategorias } from "@/lib/queries/categorias";
import { getTarjetas } from "@/lib/queries/tarjetas";
import { getEtiquetasEspacio } from "@/lib/queries/etiquetas";

/**
 * Layout raíz de la app autenticada.
 * Se ejecuta como Server Component: puede awaitar queries de Supabase.
 * Los datos necesarios para RegistrarSheet (cuentas, categorías, tarjetas,
 * etiquetas) se cargan aquí en paralelo y se pasan al AppShell client.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  // Carga paralela — si alguna falla (espacio sin configurar) devuelve []
  const [cuentas, categorias, tarjetas, etiquetasMap] = await Promise.all([
    getCuentas().catch(() => []),
    getCategorias().catch(() => []),
    getTarjetas().catch(() => []),
    getEtiquetasEspacio().catch(() => ({})),
  ]);

  return (
    <DensityProvider>
      <AppShell
        cuentas={cuentas}
        categorias={categorias}
        tarjetas={tarjetas}
        etiquetasMap={etiquetasMap}
      >
        {children}
      </AppShell>
    </DensityProvider>
  );
}
