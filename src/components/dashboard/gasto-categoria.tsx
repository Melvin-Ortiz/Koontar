"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { formatMoney, formatPorcentaje } from "@/lib/format";
import { gastoPorCategoria } from "@/lib/demo-data";

/** "Distribución de gastos" del prototipo: donut con total + leyenda tabular. */
export function GastoCategoria() {
  const total = gastoPorCategoria.reduce((s, c) => s + c.monto, 0);
  const data = gastoPorCategoria.map((c) => ({ ...c, pct: (c.monto / total) * 100 }));

  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-[15px] font-bold">Distribución de gastos</h2>
        <Link
          href="/transacciones"
          className="flex items-center gap-0.5 text-[13px] font-semibold text-primary hover:text-primary-hover"
        >
          Ver detalle <ChevronRight className="size-4" />
        </Link>
      </div>

      <div className="flex flex-col items-center gap-4 min-[440px]:flex-row min-[440px]:gap-6">
        <div className="relative size-40 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="monto"
                nameKey="categoria"
                innerRadius={52}
                outerRadius={76}
                paddingAngle={2.5}
                strokeWidth={0}
                startAngle={90}
                endAngle={-270}
              >
                {data.map((c) => (
                  <Cell key={c.categoria} fill={`var(--${c.color})`} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <Money monto={total} decimales={false} className="text-base" />
            <span className="text-[11px] font-medium text-muted-foreground">Total</span>
          </div>
        </div>

        <ul className="w-full flex-1 space-y-2">
          {data.map((c) => (
            <li key={c.categoria} className="flex items-center gap-2.5">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ background: `var(--${c.color})` }}
              />
              <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
                {c.categoria}
              </span>
              <span className="tabular shrink-0 text-[13px] font-semibold">
                {formatMoney(c.monto, "DOP", { decimales: false })}
              </span>
              <span className="tabular w-10 shrink-0 text-right text-xs text-muted-foreground">
                {formatPorcentaje(c.pct)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
