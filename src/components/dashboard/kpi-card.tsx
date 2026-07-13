"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { Card } from "@/components/ui/card";
import { SemaforoPunto } from "@/components/ui/semaforo";
import { cn } from "@/lib/utils";
import { formatMoney, formatPorcentaje } from "@/lib/format";
import type { KpiValor } from "@/lib/demo-data";

/** KPIs donde un valor menor es mejor: bajar es favorable. */
const MENOR_MEJOR = new Set(["utilizacion", "dti"]);

function valorFormateado(k: KpiValor): string {
  switch (k.formato) {
    case "money":
      return formatMoney(k.valor, "DOP", { decimales: k.valor < 1000, compacto: k.valor >= 100000 });
    case "porcentaje":
      return formatPorcentaje(k.valor);
    case "meses":
      return `${k.valor.toLocaleString("es-DO", { maximumFractionDigits: 1 })} m`;
    default:
      return String(k.valor);
  }
}

export function KpiCard({ kpi, className }: { kpi: KpiValor; className?: string }) {
  const bajo = MENOR_MEJOR.has(kpi.codigo);
  const subio = (kpi.tendencia ?? 0) > 0;
  const favorable = bajo ? !subio : subio;
  const hayTendencia = kpi.tendencia !== undefined && kpi.tendencia !== 0;

  return (
    <Card className={cn("group relative overflow-hidden p-4 transition-shadow hover:shadow-md sm:p-5", className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-semibold leading-tight text-muted-foreground">
          {kpi.nombre}
        </p>
        <SemaforoPunto estado={kpi.semaforo} />
      </div>

      <p className="tabular mt-2 text-2xl font-extrabold tracking-tight sm:text-[1.75rem]">
        {valorFormateado(kpi)}
      </p>

      <div className="mt-1.5 flex items-center gap-1.5">
        {hayTendencia && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold",
              favorable ? "bg-positive-subtle text-positive" : "bg-negative-subtle text-negative",
            )}
          >
            {subio ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}
            {Math.abs(kpi.tendencia!)}
            {kpi.formato === "money" || kpi.formato === "meses" ? "" : "%"}
          </span>
        )}
        <span className="truncate text-[11px] text-muted-foreground">{kpi.descripcion}</span>
      </div>
    </Card>
  );
}
