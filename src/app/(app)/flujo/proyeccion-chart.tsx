"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney } from "@/lib/format";
import type { MesProyectado } from "@/lib/proyeccion";

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "2026-11" → "nov 26". El eje X no cabe con el año completo a 320 px. */
function etiquetaMes(mes: string): string {
  const [anio, m] = mes.split("-");
  return `${MESES_CORTOS[Number(m) - 1]} ${anio.slice(2)}`;
}

/**
 * Saldo proyectado mes a mes.
 *
 * Se dibuja el SALDO acumulado y no el flujo de cada mes porque la pregunta que
 * §5.12 quiere responder es "¿me voy a quedar sin dinero?", y esa la contesta
 * la línea cruzando el cero — no una barra mensual que puede ser negativa tres
 * meses seguidos sin que pase nada si el colchón aguanta.
 *
 * La línea de cero va explícita: sin ella, un gráfico que solo tiene valores
 * positivos y otro que roza el rojo se ven igual.
 */
export function ProyeccionChart({ meses }: { meses: MesProyectado[] }) {
  const data = meses.map((m) => ({
    mes: etiquetaMes(m.mes),
    saldo: Number(m.saldoProyectado),
  }));

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="gradienteProyeccion" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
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
            width={44}
            tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
            tickFormatter={(v) => formatMoney(v, "DOP", { decimales: false, compacto: true })}
          />
          <ReferenceLine y={0} stroke="var(--negative)" strokeDasharray="4 4" />
          <Tooltip
            formatter={(value) =>
              formatMoney(typeof value === "number" ? value : 0, "DOP", { decimales: false })
            }
            contentStyle={{
              background: "var(--popover)",
              border: "1px solid var(--border)",
              borderRadius: "0.75rem",
              fontSize: "12px",
            }}
            labelStyle={{ fontWeight: 700 }}
          />
          <Area
            type="monotone"
            dataKey="saldo"
            name="Saldo proyectado"
            stroke="var(--primary)"
            strokeWidth={2}
            fill="url(#gradienteProyeccion)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
