"use client";

import { ScoreCard } from "@/components/dashboard/score-card";
import { StatCards } from "@/components/dashboard/stat-cards";
import { ResumenMes } from "@/components/dashboard/resumen-mes";
import { GastoCategoria } from "@/components/dashboard/gasto-categoria";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { CuentasMini } from "@/components/dashboard/cuentas-mini";
import { BannerMotivacional } from "@/components/dashboard/banner-motivacional";
import { useRegistrar } from "@/components/layout/app-shell";
import { espacio } from "@/lib/demo-data";

export default function DashboardPage() {
  const { abrir } = useRegistrar();
  const nombre = espacio.usuario.split(" ")[0];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Saludo */}
      <div>
        <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">
          ¡Buenos días, {nombre}! 👋
        </h1>
        <p className="text-sm text-muted-foreground">
          Aquí tienes un resumen de tu salud financiera.
        </p>
      </div>

      <ScoreCard />
      <StatCards />
      <ResumenMes />

      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <GastoCategoria />
        </div>
        <div className="lg:col-span-2">
          <CuentasMini />
        </div>
      </div>

      <QuickActions onRegistrar={abrir} />
      <BannerMotivacional />
    </div>
  );
}
