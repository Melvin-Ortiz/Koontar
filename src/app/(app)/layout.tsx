import type { ReactNode } from "react";
import { DensityProvider } from "@/components/providers/density-provider";
import { AppShell } from "@/components/layout/app-shell";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <DensityProvider>
      <AppShell>{children}</AppShell>
    </DensityProvider>
  );
}
