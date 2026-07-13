"use client";

import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/format";
import { patrimonioSerie } from "@/lib/demo-data";
import { useDensity } from "@/components/providers/density-provider";

export function PatrimonioChart() {
  const { esAvanzado } = useDensity();
  const primero = patrimonioSerie[0].neto;
  const ultimo = patrimonioSerie[patrimonioSerie.length - 1].neto;
  const crecimiento = Math.round(((ultimo - primero) / primero) * 100);

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
        <div className="space-y-1">
          <CardTitle>Evolución patrimonial</CardTitle>
          <CardDescription>Últimos 12 meses · patrimonio neto</CardDescription>
        </div>
        <Badge variant="positive" size="sm">▲ {crecimiento}% en el año</Badge>
      </CardHeader>
      <CardContent>
        <div className="h-56 w-full sm:h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={patrimonioSerie} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="grad-neto" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="mes"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                dy={6}
              />
              <YAxis
                hide={!esAvanzado}
                tickLine={false}
                axisLine={false}
                width={44}
                tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                tickFormatter={(v) => formatMoney(v, "DOP", { decimales: false, compacto: true })}
              />
              <Tooltip content={<ChartTooltip />} cursor={{ stroke: "var(--border)", strokeWidth: 1 }} />
              <Area
                type="monotone"
                dataKey="neto"
                stroke="var(--chart-1)"
                strokeWidth={2.5}
                fill="url(#grad-neto)"
                dot={false}
                activeDot={{ r: 5, fill: "var(--chart-1)", stroke: "var(--card)", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

interface TooltipInterno {
  active?: boolean;
  label?: string | number;
  payload?: Array<{ payload: (typeof patrimonioSerie)[number] }>;
}

function ChartTooltip({ active, payload, label }: TooltipInterno) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-xl border border-border bg-popover px-3 py-2 shadow-lg">
      <p className="mb-1 text-xs font-semibold capitalize text-muted-foreground">{label}</p>
      <p className="tabular text-sm font-bold">{formatMoney(p.neto, "DOP", { decimales: false })}</p>
      <div className="mt-1 space-y-0.5 text-[11px] text-muted-foreground">
        <p className="tabular">Activos {formatMoney(p.activos, "DOP", { decimales: false, compacto: true })}</p>
        <p className="tabular">Pasivos {formatMoney(p.pasivos, "DOP", { decimales: false, compacto: true })}</p>
      </div>
    </div>
  );
}
