"use client";

import { KpiCard } from "./kpi-card";
import { useDensity } from "@/components/providers/density-provider";
import { kpis } from "@/lib/demo-data";

/**
 * Franja de KPIs. En Modo Simple muestra los 4 indicadores esenciales; en
 * Avanzado, los 7 estelares del MVP (5.11). Mismos datos, distinta densidad.
 */
export function KpiStrip() {
  const { esAvanzado } = useDensity();
  const visibles = esAvanzado
    ? kpis
    : kpis.filter((k) => ["balance_mes", "tasa_ahorro", "cobertura_fe", "patrimonio"].includes(k.codigo));

  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
          Salud financiera
        </h2>
        <span className="text-xs font-medium text-muted-foreground">
          {esAvanzado ? "7 indicadores clave" : "Vista resumida"}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {visibles.map((k) => (
          <KpiCard key={k.codigo} kpi={k} />
        ))}
      </div>
    </section>
  );
}
