import { DynamicIcon } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { Money } from "@/components/ui/money";
import { cn } from "@/lib/utils";
import { formatPorcentaje } from "@/lib/format";
import type { LineaPresupuesto } from "@/lib/demo-data";
import type { Semaforo } from "@/lib/demo-data";

/**
 * Umbrales por defecto del documento (5.2.5): verde <80%, amarillo 80-100%,
 * rojo >100%. En el sistema real vienen de parametros_espacio (editables).
 */
export function semaforoEjecucion(gastado: number, presupuestado: number): Semaforo {
  if (presupuestado <= 0) return "verde";
  const pct = (gastado / presupuestado) * 100;
  if (pct > 100) return "rojo";
  if (pct >= 80) return "amarillo";
  return "verde";
}

export function LineaPresupuestoRow({
  linea,
  detallada = false,
}: {
  linea: LineaPresupuesto;
  detallada?: boolean;
}) {
  const pct = (linea.gastado / linea.presupuestado) * 100;
  const estado = semaforoEjecucion(linea.gastado, linea.presupuestado);
  const disponible = linea.presupuestado - linea.gastado;
  const excedido = disponible < 0;

  return (
    <div className="py-3.5">
      <div className="flex items-center gap-3">
        <div
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-xl",
            estado === "rojo"
              ? "bg-negative-subtle text-negative"
              : estado === "amarillo"
                ? "bg-caution-subtle text-caution"
                : "bg-positive-subtle text-positive",
          )}
        >
          <DynamicIcon name={linea.icono} className="size-[18px]" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-semibold">{linea.categoria}</p>
            <p className="tabular shrink-0 text-sm font-semibold">
              <Money monto={linea.gastado} decimales={false} className="font-semibold" />
              <span className="font-normal text-muted-foreground">
                {" / "}
                <Money monto={linea.presupuestado} decimales={false} className="font-normal text-muted-foreground" />
              </span>
            </p>
          </div>

          <div className="mt-2 flex items-center gap-2">
            <Progress valor={pct} color={estado} alto="sm" mostrarDesborde className="flex-1" />
            <span className="tabular w-9 shrink-0 text-right text-[11px] font-semibold text-muted-foreground">
              {formatPorcentaje(Math.min(pct, 999))}
            </span>
          </div>

          {detallada && (
            <p
              className={cn(
                "tabular mt-1.5 text-xs font-medium",
                excedido ? "text-negative" : "text-muted-foreground",
              )}
            >
              {excedido ? (
                <>Excedido por <Money monto={Math.abs(disponible)} decimales={false} className="text-xs text-negative" /></>
              ) : (
                <>Disponible <Money monto={disponible} decimales={false} className="text-xs text-positive" /></>
              )}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
