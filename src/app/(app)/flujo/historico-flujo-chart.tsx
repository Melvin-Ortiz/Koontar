"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMoney } from "@/lib/format";
import type { FlujoMensualItem } from "@/lib/queries/resumen";

/** Barras agrupadas ingresos/gastos por mes -- serieHistorica ya viene calculada con Dinero.js. */
export function HistoricoFlujoChart({ data }: { data: FlujoMensualItem[] }) {
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid
            stroke="color-mix(in oklch, var(--foreground) 8%, transparent)"
            strokeDasharray="3 4"
            vertical={false}
          />
          <XAxis
            dataKey="mes"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={40}
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            tickFormatter={(v) => formatMoney(v, "DOP", { decimales: false, compacto: true })}
          />
          <Tooltip
            formatter={(value) => formatMoney(typeof value === "number" ? value : 0, "DOP", { decimales: false })}
            contentStyle={{
              background: "var(--popover)",
              border: "1px solid var(--border)",
              borderRadius: 12,
              fontSize: 12,
            }}
          />
          <Bar dataKey="ingresos" name="Ingresos" fill="var(--positive)" radius={[4, 4, 0, 0]} />
          <Bar dataKey="gastos" name="Gastos" fill="var(--negative)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
