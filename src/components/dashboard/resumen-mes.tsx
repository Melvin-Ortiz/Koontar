import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, ChevronRight, PiggyBank } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { cn } from "@/lib/utils";
import type { ResumenMes as ResumenMesType } from "@/lib/queries/resumen";

export interface ResumenMesProps {
  resumen?: ResumenMesType | null;
}

/**
 * "Resumen del mes": Ingresos / Gastos / Flujo neto en tres columnas.
 */
export function ResumenMes({ resumen }: ResumenMesProps) {
  const ingresos = resumen ? resumen.ingresos : "0.00";
  const gastos = resumen ? resumen.gastos : "0.00";
  const flujo = resumen ? resumen.flujo : "0.00";

  const cols = [
    {
      label: "Ingresos",
      monto: ingresos,
      color: "text-positive",
      icono: ArrowDownLeft,
      iconoBg: "bg-positive-subtle text-positive",
    },
    {
      label: "Gastos",
      monto: gastos,
      color: "text-negative",
      icono: ArrowUpRight,
      iconoBg: "bg-negative-subtle text-negative",
    },
    {
      label: "Flujo neto",
      monto: flujo,
      color: "text-primary",
      icono: PiggyBank,
      iconoBg: "bg-primary-subtle text-primary",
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
            </div>
          );
        })}
      </div>
    </Card>
  );
}

