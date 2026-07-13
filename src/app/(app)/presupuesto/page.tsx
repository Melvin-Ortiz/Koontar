import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { PorAsignar } from "@/components/presupuesto/por-asignar";
import { Macro503020 } from "@/components/presupuesto/macro-503020";
import { LineaPresupuestoRow } from "@/components/presupuesto/linea-presupuesto";
import { presupuesto } from "@/lib/demo-data";
import { nombrePeriodo } from "@/lib/format";

export const metadata: Metadata = { title: "Presupuesto" };

export default function PresupuestoPage() {
  return (
    <div>
      <PageHeader
        titulo="Presupuesto"
        subtitulo={`Tu plan de ${nombrePeriodo(new Date(2026, 6, 1))} · un motor, muchos métodos`}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <PorAsignar />
        <Macro503020 />
      </div>

      <Card className="mt-6">
        <div className="flex items-center justify-between px-5 pt-5 sm:px-6 sm:pt-6">
          <h2 className="text-base font-bold tracking-tight">Categorías</h2>
          <span className="text-xs font-medium text-muted-foreground">
            {presupuesto.lineas.length} sobres asignados
          </span>
        </div>
        <CardContent className="pt-2">
          <div className="divide-y divide-border">
            {presupuesto.lineas.map((l) => (
              <LineaPresupuestoRow key={l.id} linea={l} detallada />
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
