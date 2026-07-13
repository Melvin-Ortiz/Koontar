import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, ChevronRight, PiggyBank } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { cn } from "@/lib/utils";
import { totalesMes } from "@/lib/demo-data";

/**
 * "Resumen del mes" del prototipo: Ingresos / Gastos / Ahorro en tres
 * columnas con variación vs el mes anterior.
 */
export function ResumenMes() {
  const cols = [
    {
      label: "Ingresos",
      monto: totalesMes.ingresos,
      color: "text-positive",
      icono: ArrowDownLeft,
      iconoBg: "bg-positive-subtle text-positive",
      variacion: totalesMes.variacionIngresos,
      variacionFavorable: totalesMes.variacionIngresos >= 0,
    },
    {
      label: "Gastos",
      monto: totalesMes.gastos,
      color: "text-negative",
      icono: ArrowUpRight,
      iconoBg: "bg-negative-subtle text-negative",
      variacion: totalesMes.variacionGastos,
      variacionFavorable: totalesMes.variacionGastos <= 0,
    },
    {
      label: "Ahorro",
      monto: totalesMes.ahorro,
      color: "text-primary",
      icono: PiggyBank,
      iconoBg: "bg-primary-subtle text-primary",
      variacion: totalesMes.variacionAhorro,
      variacionFavorable: totalesMes.variacionAhorro >= 0,
    },
  ];

  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[15px] font-bold">Resumen del mes</h2>
        <Link
          href="/flujo"
          className="flex items-center gap-0.5 text-[13px] font-semibold text-primary hover:text-primary-hover"
        >
          Ver más <ChevronRight className="size-4" />
        </Link>
      </div>

      <div className="grid grid-cols-3 divide-x divide-border">
        {cols.map((c) => {
          const Icon = c.icono;
          return (
            <div key={c.label} className="flex flex-col items-center gap-1 px-1 py-1 text-center">
              <span className={cn("flex size-8 items-center justify-center rounded-full", c.iconoBg)}>
                <Icon className="size-4" />
              </span>
              <p className="text-xs font-medium text-muted-foreground">{c.label}</p>
              <Money
                monto={c.monto}
                decimales={false}
                className={cn("text-[15px] font-extrabold min-[420px]:text-base", c.color)}
              />
              <p
                className={cn(
                  "text-[11px] font-semibold",
                  c.variacionFavorable ? "text-positive" : "text-negative",
                )}
              >
                {c.variacion >= 0 ? "↑" : "↓"} {Math.abs(c.variacion)}%{" "}
                <span className="font-medium text-muted-foreground">vs mayo</span>
              </p>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
