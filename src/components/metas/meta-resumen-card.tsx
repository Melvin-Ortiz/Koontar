"use client";

import { CalendarDays, Target, BarChart3, ChevronDown, ArrowUpRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { cn } from "@/lib/utils";

// Función simple para formatear en K o M (ej. 18500 -> 18.5k)
function formatoAbreviado(monto: number): string {
  if (monto >= 1000000) {
    return (monto / 1000000).toFixed(1).replace(/\.0$/, "") + "M";
  }
  if (monto >= 1000) {
    return (monto / 1000).toFixed(1).replace(/\.0$/, "") + "k";
  }
  return monto.toString();
}

export function MetaResumenCard({
  activas,
  ahorradoTotal,
  progresoPromedio,
  esAvanzado,
}: {
  activas: number;
  ahorradoTotal: number;
  progresoPromedio: number;
  esAvanzado: boolean;
}) {
  // Simulación de incremento para el ejemplo visual
  const incrementoMes = 18500;

  return (
    <Card className="p-4 pb-4">
      <div className="mb-6 flex items-center justify-between">
        <p className="flex items-center gap-2 text-sm font-bold">
          <CalendarDays className="size-4 text-muted-foreground" />
          Resumen de metas
        </p>
        <button
          type="button"
          className="flex items-center gap-1 text-[13px] font-semibold text-muted-foreground hover:text-foreground"
        >
          Este año <ChevronDown className="size-4" />
        </button>
      </div>

      {/* Ahorro total principal */}
      <div className="mb-4 pl-1">
        <span className="text-xs font-medium text-muted-foreground">
          Ahorro total
        </span>
        <div className="flex items-center gap-2 flex-nowrap overflow-hidden">
          <Money
            monto={ahorradoTotal}
            decimales={false}
            className="text-[26px] font-extrabold tracking-tight leading-none shrink min-w-0 truncate"
          />
          <div className="flex shrink-0 items-center rounded-full bg-positive-subtle px-1.5 py-0.5 text-[12px] font-bold text-positive">
            <ArrowUpRight className="mr-0.5 size-3" strokeWidth={3} />
            {formatoAbreviado(incrementoMes)}+
          </div>
        </div>
      </div>

      <div className="flex divide-x divide-border border-t border-border pt-4">
        {/* Metas activas */}
        <div className="flex flex-1 items-center justify-start gap-3 pl-4 pr-2">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-500">
            <Target className="size-5" />
          </div>
          <div className="min-w-0">
            <span className="block text-xl font-extrabold leading-tight">{activas}</span>
            {/* Sin `whitespace-nowrap`: a 320px cada columna deja ~51px para el
                texto y estas etiquetas piden 78px, así que el `min-w-0` del
                padre no podía hacer nada y la página desbordaba 21px. Partir en
                dos líneas es preferible a recortar la etiqueta. */}
            <span className="block text-xs font-medium leading-tight text-muted-foreground">
              Metas activas
            </span>
          </div>
        </div>

        {/* Progreso */}
        <div className="flex flex-1 items-center justify-start gap-3 pl-4 pr-2">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-purple-500/10 text-purple-500">
            <BarChart3 className="size-5" />
          </div>
          <div className="min-w-0">
            <span className="block text-xl font-extrabold leading-tight">{progresoPromedio}%</span>
            <span className="block text-xs font-medium leading-tight text-muted-foreground">
              Progreso promedio
            </span>
          </div>
        </div>
      </div>
    </Card>
  );
}
