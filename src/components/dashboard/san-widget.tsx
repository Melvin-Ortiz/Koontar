import { RefreshCw, ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { getSanesByEspacio } from "@/lib/queries/san";
import { formatFecha } from "@/lib/format";
import Link from "next/link";

export async function SanWidget() {
  const sanes = await getSanesByEspacio().catch(() => []);
  if (sanes.length === 0) return null;

  const sanActivo = sanes[0];

  return (
    <Card className="p-4 bg-card border-primary/20 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <RefreshCw className="size-4 shrink-0 text-primary" />
          <span className="truncate text-sm font-bold">{sanActivo.nombre}</span>
        </div>
        <Link href="/san" className="flex shrink-0 items-center gap-1 text-xs font-semibold text-primary">
          Ver SAN <ArrowRight className="size-3" />
        </Link>
      </div>

      <div className="flex items-center justify-between text-xs pt-1 border-t border-border/50">
        <span className="text-muted-foreground">
          Turno {sanActivo.mi_turno_numero} ({formatFecha(sanActivo.fecha_turno_cobro, true)})
        </span>
        <span className="font-bold">
          Pozo: <Money monto={sanActivo.monto_pozo} decimales={false} />
        </span>
      </div>
    </Card>
  );
}
