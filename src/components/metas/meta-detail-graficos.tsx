"use client";
import type { ValueType } from "recharts/types/component/DefaultTooltipContent";

import { ChevronDown } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import type { Objetivo } from "@/lib/demo-data";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

/**
 * Tab Gráficos del detalle de meta (solo modo Avanzado).
 * Muestra la evolución del ahorro como gráfico de área con Recharts.
 */
export function MetaDetailGraficos({ meta }: { meta: Objetivo }) {
  const serie = meta.serieProgreso ?? [];

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold">Evolución del ahorro</h3>
          <button
            type="button"
            className="flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            Últimos 12 meses <ChevronDown className="size-3.5" />
          </button>
        </div>

        {serie.length > 0 ? (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={serie}
                margin={{ top: 4, right: 4, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="gradMeta" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor={`var(--${meta.color})`}
                      stopOpacity={0.35}
                    />
                    <stop
                      offset="100%"
                      stopColor={`var(--${meta.color})`}
                      stopOpacity={0.02}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--border)"
                  vertical={false}
                />
                <XAxis
                  dataKey="mes"
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) =>
                    v >= 1000 ? `${Math.round(v / 1000)}K` : String(v)
                  }
                  width={45}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                  formatter={(val: ValueType | undefined) => [
                    `RD$ ${Number(val).toLocaleString("es-DO")}`,
                    "Ahorrado",
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="monto"
                  stroke={`var(--${meta.color})`}
                  strokeWidth={2.5}
                  fill="url(#gradMeta)"
                  dot={{ r: 3, fill: `var(--${meta.color})`, strokeWidth: 0 }}
                  activeDot={{
                    r: 5,
                    fill: `var(--${meta.color})`,
                    strokeWidth: 2,
                    stroke: "var(--card)",
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
            No hay datos de progreso disponibles.
          </div>
        )}

        {/* Último valor destacado */}
        {serie.length > 0 && (
          <div className="mt-4 flex items-center justify-center gap-1 border-b border-border/60 pb-3">
            <span className="size-2 rounded-full" style={{ background: `var(--${meta.color})` }} />
            <span className="text-xs font-medium text-muted-foreground">
              Acumulado actual:{" "}
            </span>
            <Money
              monto={serie[serie.length - 1].monto}
              decimales={false}
              className="text-xs font-bold"
            />
          </div>
        )}
      </Card>

      {/* Tabla detallada de cantidades */}
      {serie.length > 0 && (
        <Card className="p-4">
          <h3 className="mb-3 text-sm font-bold">Desglose mensual de ahorro</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border/80 text-muted-foreground font-semibold">
                  <th className="pb-2">Mes</th>
                  <th className="pb-2 text-right">Acumulado</th>
                  <th className="pb-2 text-right">Variación</th>
                  <th className="pb-2 text-right">% Meta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {[...serie].reverse().map((item, index, arr) => {
                  // Dado que arr está invertido:
                  // El mes anterior real corresponde al elemento siguiente en el array invertido (index + 1)
                  const prevItem = arr[index + 1];
                  const variacion = prevItem ? item.monto - prevItem.monto : item.monto;
                  const pctMeta = Math.round((item.monto / meta.objetivo) * 100);

                  return (
                    <tr key={item.mes} className="hover:bg-muted/10">
                      <td className="py-2.5 font-bold text-foreground">{item.mes}</td>
                      <td className="py-2.5 text-right font-semibold">
                        <Money monto={item.monto} decimales={false} className="text-xs text-foreground" />
                      </td>
                      <td className="py-2.5 text-right font-medium">
                        {variacion > 0 ? (
                          <span className="text-positive font-bold">
                            +<Money monto={variacion} decimales={false} className="text-xs text-positive inline" />
                          </span>
                        ) : variacion < 0 ? (
                          <span className="text-negative font-bold">
                            <Money monto={variacion} decimales={false} className="text-xs text-negative inline" />
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-2.5 text-right font-bold text-muted-foreground">
                        {pctMeta}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
