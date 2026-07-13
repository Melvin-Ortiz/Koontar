import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Money } from "@/components/ui/money";
import { LineaPresupuestoRow, semaforoEjecucion } from "@/components/presupuesto/linea-presupuesto";
import { presupuesto } from "@/lib/demo-data";
import { formatPorcentaje } from "@/lib/format";

export function PresupuestoMini() {
  const totalPres = presupuesto.lineas.reduce((s, l) => s + l.presupuestado, 0);
  const totalGast = presupuesto.lineas.reduce((s, l) => s + l.gastado, 0);
  const pct = (totalGast / totalPres) * 100;
  const estado = semaforoEjecucion(totalGast, totalPres);
  const top = [...presupuesto.lineas].sort((a, b) => b.gastado - a.gastado).slice(0, 4);

  return (
    <Card>
      <div className="flex items-center justify-between px-5 pt-5 sm:px-6 sm:pt-6">
        <div>
          <h2 className="text-base font-bold tracking-tight">Presupuesto de {presupuesto.periodo}</h2>
          <p className="text-xs text-muted-foreground">
            Has usado {formatPorcentaje(pct)} de tu plan
          </p>
        </div>
        <Link
          href="/presupuesto"
          className="flex items-center gap-0.5 text-sm font-semibold text-primary transition-colors hover:text-primary-hover"
        >
          Gestionar
          <ChevronRight className="size-4" />
        </Link>
      </div>
      <CardContent className="space-y-1 pt-4">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium text-muted-foreground">Total del mes</span>
          <span className="tabular font-bold">
            <Money monto={totalGast} decimales={false} /> / <Money monto={totalPres} decimales={false} className="font-normal text-muted-foreground" />
          </span>
        </div>
        <Progress valor={pct} color={estado} mostrarDesborde className="mb-3" />
        <div className="divide-y divide-border">
          {top.map((l) => (
            <LineaPresupuestoRow key={l.id} linea={l} />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
