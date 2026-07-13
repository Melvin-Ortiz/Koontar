import { CheckCircle2, CircleDollarSign } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { Progress } from "@/components/ui/progress";
import { presupuesto } from "@/lib/demo-data";

/**
 * Contador "Por asignar" del modo asignación total / Base Cero (5.2.1). La meta
 * es que Ingreso − Σ asignaciones = 0. Validación suave: informa, no bloquea.
 */
export function PorAsignar() {
  const asignado = presupuesto.lineas.reduce((s, l) => s + l.presupuestado, 0);
  const porAsignar = presupuesto.ingresoEstimado - asignado;
  const pct = (asignado / presupuesto.ingresoEstimado) * 100;
  const completo = porAsignar === 0;

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
              <CircleDollarSign className="size-4" />
              Por asignar
            </p>
            <Money
              monto={porAsignar}
              decimales={false}
              className={`mt-1 block text-3xl sm:text-4xl ${
                porAsignar < 0 ? "text-negative" : completo ? "text-positive" : "text-foreground"
              }`}
            />
          </div>
          {completo && (
            <span className="flex items-center gap-1 rounded-full bg-positive-subtle px-2.5 py-1 text-xs font-bold text-positive">
              <CheckCircle2 className="size-4" /> Cuadrado
            </span>
          )}
        </div>

        <Progress valor={pct} color={porAsignar < 0 ? "rojo" : "primary"} className="mt-4" />

        <div className="mt-3 flex justify-between text-sm">
          <span className="text-muted-foreground">
            Ingreso estimado{" "}
            <Money monto={presupuesto.ingresoEstimado} decimales={false} className="font-semibold text-foreground" />
          </span>
          <span className="text-muted-foreground">
            Asignado{" "}
            <Money monto={asignado} decimales={false} className="font-semibold text-foreground" />
          </span>
        </div>

        {porAsignar > 0 && (
          <p className="mt-3 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            Te queda dinero sin trabajo. Asígnalo a una categoría, meta o pago de deuda para
            que cada peso tenga un propósito.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
