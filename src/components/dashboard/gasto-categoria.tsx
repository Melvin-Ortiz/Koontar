"use client";

import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { formatMoney, formatPorcentaje } from "@/lib/format";
import { gastoPorCategoria } from "@/lib/demo-data";

export function GastoCategoria() {
  const total = gastoPorCategoria.reduce((s, c) => s + c.monto, 0);
  const data = gastoPorCategoria.map((c) => ({ ...c, pct: (c.monto / total) * 100 }));

  return (
    <Card>
      <CardHeader className="space-y-1">
        <CardTitle>¿A dónde se va el dinero?</CardTitle>
        <CardDescription>Gastos de julio por categoría</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
          {/* Donut con total al centro */}
          <div className="relative size-44 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="monto"
                  nameKey="categoria"
                  innerRadius={58}
                  outerRadius={84}
                  paddingAngle={2}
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
              <span className="text-[11px] font-medium text-muted-foreground">Total</span>
              <Money monto={total} className="text-lg" decimales={false} compacto />
            </div>
          </div>

          {/* Ranking */}
          <ul className="w-full flex-1 space-y-2.5">
            {data.slice(0, 6).map((c) => (
              <li key={c.categoria} className="flex items-center gap-3">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ background: `var(--${c.color})` }}
                />
                <span className="flex-1 truncate text-sm font-medium">{c.categoria}</span>
                <span className="tabular text-xs text-muted-foreground">
                  {formatPorcentaje(c.pct)}
                </span>
                <span className="tabular w-24 text-right text-sm font-semibold">
                  {formatMoney(c.monto, "DOP", { decimales: false })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
