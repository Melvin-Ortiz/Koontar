import { ArrowRightLeft, Landmark } from "lucide-react";
import { DynamicIcon } from "@/components/ui/icon";
import { Money } from "@/components/ui/money";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatFechaRelativa } from "@/lib/format";
import type { Movimiento } from "@/lib/demo-data";

/**
 * Fila de movimiento. El color y el signo del monto siguen la regla contable:
 * ingreso suma (verde), gasto/pago restan (rojo), transferencia es neutra
 * (nunca cuenta como gasto — 5.1.2).
 */
export function MovimientoItem({
  mov,
  className,
}: {
  mov: Movimiento;
  className?: string;
}) {
  const esEntrada = mov.tipo === "ingreso";
  const esNeutro = mov.tipo === "transferencia_interna" || mov.tipo === "ajuste";
  const signo = esEntrada ? 1 : esNeutro ? 0 : -1;

  const iconoTipo =
    mov.tipo === "transferencia_interna" ? (
      <ArrowRightLeft className="size-5" />
    ) : mov.tipo === "pago_deuda" ? (
      <Landmark className="size-5" />
    ) : (
      <DynamicIcon name={mov.categoriaIcono} className="size-5" />
    );

  const colorIcono = esEntrada
    ? "bg-positive-subtle text-positive"
    : esNeutro
      ? "bg-secondary text-secondary-foreground"
      : "bg-muted text-muted-foreground";

  return (
    <div className={cn("flex items-center gap-3 py-3", className)}>
      <div className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", colorIcono)}>
        {iconoTipo}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-semibold">{mov.descripcion}</p>
          {mov.esHormiga && (
            <span title="Gasto hormiga" className="text-xs">🐜</span>
          )}
          {mov.esExtraordinario && (
            <Badge variant="caution" size="sm">Extraordinario</Badge>
          )}
        </div>
        <p className="truncate text-xs text-muted-foreground">
          {mov.categoria ? `${mov.categoria} · ` : ""}
          {mov.cuenta}
        </p>
      </div>

      <div className="shrink-0 text-right">
        <Money
          monto={esNeutro ? mov.monto : signo * mov.monto}
          moneda={mov.moneda}
          signoExplicito={!esNeutro}
          colorearSigno={!esNeutro}
          className={cn("text-sm", esNeutro && "text-muted-foreground")}
        />
        <p className="text-xs text-muted-foreground">{formatFechaRelativa(mov.fecha)}</p>
      </div>
    </div>
  );
}
