import type { Metadata } from "next";
import { HeroBalance } from "@/components/dashboard/hero-balance";
import { KpiStrip } from "@/components/dashboard/kpi-strip";
import { PatrimonioChart } from "@/components/dashboard/patrimonio-chart";
import { GastoCategoria } from "@/components/dashboard/gasto-categoria";
import { MovimientosRecientes } from "@/components/dashboard/movimientos-recientes";
import { PresupuestoMini } from "@/components/dashboard/presupuesto-mini";
import { MetasMini } from "@/components/dashboard/metas-mini";
import { HormigaInsight } from "@/components/dashboard/hormiga-insight";

export const metadata: Metadata = { title: "Inicio" };

export default function DashboardPage() {
  return (
    <div className="space-y-6 sm:space-y-7">
      <HeroBalance />
      <KpiStrip />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <PatrimonioChart />
          <GastoCategoria />
          <MovimientosRecientes />
        </div>
        <div className="space-y-6">
          <PresupuestoMini />
          <HormigaInsight />
          <MetasMini />
        </div>
      </div>
    </div>
  );
}
