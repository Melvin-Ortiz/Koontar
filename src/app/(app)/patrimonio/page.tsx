"use client";

import { ArrowUpRight, ChevronRight } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon";
import { Money } from "@/components/ui/money";
import { formatMoney } from "@/lib/format";
import { patrimonio, patrimonioSerie } from "@/lib/demo-data";

/**
 * Patrimonio neto (5.10) — total con delta, evolución (snapshots mensuales),
 * activos vs pasivos y desglose por componente.
 */
export default function PatrimonioPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Patrimonio neto</h1>

      {/* Total + evolución */}
      <Card className="p-4 sm:p-5">
        <p className="text-xs font-medium text-muted-foreground">Patrimonio neto total</p>
        <div className="mt-1 flex flex-wrap items-baseline gap-2">
          <Money monto={patrimonio.neto} decimales={false} className="text-3xl font-extrabold" />
          <span className="flex items-center gap-0.5 rounded-full bg-positive-subtle px-2 py-0.5 text-xs font-bold text-positive">
            <ArrowUpRight className="size-3.5" />
            <Money monto={patrimonio.deltaVsMesAnterior} decimales={false} compacto className="text-xs font-bold text-positive" />{" "}
            vs. mayo
          </span>
        </div>

        <div className="mt-4 h-44 w-full sm:h-52">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={patrimonioSerie} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="grad-patrimonio" x1="0" y1="0" x2="0" y2="1">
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
              <YAxis
                width={42}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                tickFormatter={(v: number) => formatMoney(v, "DOP", { decimales: false, compacto: true }).replace("RD$ ", "")}
              />
              <Tooltip content={<TooltipPatrimonio />} cursor={{ stroke: "var(--border)" }} />
              <Area
                type="monotone"
                dataKey="neto"
                stroke="var(--positive)"
                strokeWidth={2.5}
                fill="url(#grad-patrimonio)"
                dot={{ r: 3, fill: "var(--positive)", strokeWidth: 0 }}
                activeDot={{ r: 5, fill: "var(--positive)", stroke: "var(--card)", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Activos vs pasivos */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Activos</p>
          <Money monto={patrimonio.activos} decimales={false} className="mt-1 block text-lg font-extrabold text-positive sm:text-xl" />
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Pasivos</p>
          <Money monto={patrimonio.pasivos} decimales={false} className="mt-1 block text-lg font-extrabold text-negative sm:text-xl" />
        </Card>
      </div>

      {/* Detalle */}
      <section className="space-y-2.5">
        <h2 className="text-[15px] font-bold">Detalle</h2>
        <Card className="divide-y divide-border p-0">
          {patrimonio.detalle.map((d) => (
            <button
              key={d.nombre}
              type="button"
              className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50"
            >
              <IconTile name={d.icono} color={d.color} className="size-9 rounded-lg" iconClassName="size-4" />
              <p className="min-w-0 flex-1 truncate text-sm font-semibold">{d.nombre}</p>
              <Money monto={d.monto} decimales={false} className="shrink-0 text-sm" />
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </Card>
      </section>
    </div>
  );
}

function TooltipPatrimonio({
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
