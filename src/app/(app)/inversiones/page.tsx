"use client";

import { ArrowUpRight } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon";
import { Money } from "@/components/ui/money";
import { formatMoney } from "@/lib/format";
import { inversiones } from "@/lib/demo-data";

/**
 * Inversiones (5.9, MVP = registro) — valor total con variación, evolución y
 * composición del portafolio con % por clase. La analítica (ROI/CAGR) es Fase 2.
 */
export default function InversionesPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Inversiones</h1>

      {/* Valor total */}
      <Card className="p-4 sm:p-5">
        <p className="text-xs font-medium text-muted-foreground">Valor total de inversiones</p>
        <div className="mt-1 flex flex-wrap items-baseline gap-2">
          <Money monto={inversiones.total} decimales={false} className="text-3xl font-extrabold text-positive" />
          <span className="flex items-center gap-0.5 rounded-full bg-positive-subtle px-2 py-0.5 text-xs font-bold text-positive">
            <ArrowUpRight className="size-3.5" />
            <Money monto={inversiones.delta} decimales={false} compacto className="text-xs font-bold text-positive" />{" "}
            ({inversiones.deltaPct}%)
          </span>
        </div>

        <div className="mt-4 h-36 w-full sm:h-44">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={inversiones.serie} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="grad-inv" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--positive)" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="var(--positive)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="mes"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                dy={6}
              />
              <Tooltip content={<TooltipInv />} cursor={{ stroke: "var(--border)" }} />
              <Area
                type="monotone"
                dataKey="valor"
                stroke="var(--positive)"
                strokeWidth={2.5}
                fill="url(#grad-inv)"
                dot={{ r: 3, fill: "var(--positive)", strokeWidth: 0 }}
                activeDot={{ r: 5, fill: "var(--positive)", stroke: "var(--card)", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Portafolio */}
      <section className="space-y-2.5">
        <h2 className="text-[15px] font-bold">Portafolio</h2>
        <Card className="divide-y divide-border p-0">
          {inversiones.portafolio.map((p) => (
            <div key={p.nombre} className="flex items-center gap-3 px-4 py-3">
              <IconTile name={p.icono} color={p.color} className="size-9 rounded-lg" iconClassName="size-4" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{p.nombre}</p>
                <div className="mt-1 h-1.5 w-full max-w-40 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${p.pct}%`, background: `var(--${p.color})` }}
                  />
                </div>
              </div>
              <div className="shrink-0 text-right">
                <Money monto={p.monto} decimales={false} className="block text-sm" />
                <p className="tabular text-[11px] font-semibold text-muted-foreground">{p.pct}%</p>
              </div>
            </div>
          ))}
        </Card>
      </section>

      <p className="px-1 text-xs leading-relaxed text-muted-foreground">
        Los precios se capturan manualmente en el MVP (5.9.2). El análisis de
        rendimiento (ROI, CAGR, diversificación) llega en la Fase 2 del producto.
      </p>
    </div>
  );
}

function TooltipInv({
  active,
  payload,
  label,
}: {
  active?: boolean;
  label?: string | number;
  payload?: Array<{ value?: number }>;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-border bg-popover px-3 py-2 shadow-lg">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <p className="tabular text-sm font-bold">
        {formatMoney(payload[0].value ?? 0, "DOP", { decimales: false })}
      </p>
    </div>
  );
}
