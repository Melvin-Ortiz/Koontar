"use client";

import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { formatMoney } from "@/lib/format";
import { flujoMensual, totalesMes } from "@/lib/demo-data";

/**
 * Flujo de caja — ingresos vs. gastos vs. ahorro del mes actual y la
 * evolución mensual en barras agrupadas (verde/rojo/azul, como el prototipo).
 */
export default function FlujoPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Flujo de caja</h1>

      {/* Mes actual */}
      <Card className="divide-y divide-border p-0">
        <Fila etiqueta="Ingresos" color="bg-positive" monto={totalesMes.ingresos} clase="text-positive" />
        <Fila etiqueta="Gastos" color="bg-negative" monto={totalesMes.gastos} clase="text-negative" />
        <Fila etiqueta="Ahorro / Flujo neto" color="bg-primary" monto={totalesMes.ahorro} clase="text-primary" />
      </Card>

      {/* Evolución mensual */}
      <Card className="p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-bold">Evolución mensual</h2>
          <div className="flex items-center gap-3 text-[11px] font-semibold text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-positive" /> Ingresos
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-negative" /> Gastos
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-primary" /> Ahorro
            </span>
          </div>
        </div>

        <div className="h-56 w-full sm:h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={flujoMensual} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} barGap={2}>
              <XAxis
                dataKey="mes"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                dy={6}
              />
              <YAxis
                width={36}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
              />
              <Tooltip content={<TooltipFlujo />} cursor={{ fill: "color-mix(in oklch, var(--muted) 60%, transparent)" }} />
              <Bar dataKey="ingresos" fill="var(--positive)" radius={[3, 3, 0, 0]} maxBarSize={14} />
              <Bar dataKey="gastos" fill="var(--negative)" radius={[3, 3, 0, 0]} maxBarSize={14} />
              <Bar dataKey="ahorro" fill="var(--primary)" radius={[3, 3, 0, 0]} maxBarSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}

function Fila({
  etiqueta,
  color,
  monto,
  clase,
}: {
  etiqueta: string;
  color: string;
  monto: number;
  clase: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3.5">
      <p className="flex items-center gap-2.5 text-sm font-semibold">
        <span className={`size-2.5 rounded-full ${color}`} />
        {etiqueta}
      </p>
      <Money monto={monto} decimales={false} className={`text-base font-extrabold ${clase}`} />
    </div>
  );
}

function TooltipFlujo({
  active,
  payload,
  label,
}: {
  active?: boolean;
  label?: string | number;
  payload?: Array<{ dataKey?: string | number; value?: number; color?: string }>;
}) {
  if (!active || !payload?.length) return null;
  const nombres: Record<string, string> = { ingresos: "Ingresos", gastos: "Gastos", ahorro: "Ahorro" };
  return (
    <div className="rounded-xl border border-border bg-popover px-3 py-2 shadow-lg">
      <p className="mb-1 text-xs font-semibold text-muted-foreground">{label}</p>
      {payload.map((p) => (
        <p key={String(p.dataKey)} className="tabular flex items-center gap-1.5 text-xs font-semibold">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          {nombres[String(p.dataKey)] ?? p.dataKey}: {formatMoney(p.value ?? 0, "DOP", { decimales: false })}
        </p>
      ))}
    </div>
  );
}
