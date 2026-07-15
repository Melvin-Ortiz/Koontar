"use client";

import { Rocket, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";

export function MetaBanner({
  ahorradoTotal,
  progresoPromedio,
  esAvanzado,
}: {
  ahorradoTotal: number;
  progresoPromedio: number;
  esAvanzado: boolean;
}) {
  return (
    <Card className="flex items-center gap-4 bg-green-500/10 p-4 transition-colors hover:bg-green-500/15 cursor-pointer border-transparent">
      <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-green-500 text-white shadow-sm">
        <Rocket className="size-6" />
      </div>

      <div className="flex-1">
        <h3 className="text-sm font-bold text-green-700 dark:text-green-500">
          ¡Vas excelente!
        </h3>
        <p className="mt-0.5 text-[13px] font-medium text-muted-foreground leading-tight">
          Llevas <Money monto={ahorradoTotal} decimales={false} className="font-bold text-foreground" /> ahorrados este año.
          Sigue así para alcanzar todas tus metas.
        </p>
      </div>

      <ChevronRight className="size-5 shrink-0 text-green-600/50" />
    </Card>
  );
}
