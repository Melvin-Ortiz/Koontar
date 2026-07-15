"use client";

import { TrendingUp, CalendarDays, Clock, ArrowUpRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Money } from "@/components/ui/money";
import { formatFecha } from "@/lib/format";
import type { Objetivo } from "@/lib/demo-data";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  ReferenceLine,
} from "recharts";

/**
 * Tab Proyecciones del detalle de meta (solo modo Avanzado).
 * Muestra proyección de cuándo se alcanzará la meta, ritmo actual
 * vs. ritmo necesario, y predicción de fecha.
 */
export function MetaDetailProyecciones({ meta }: { meta: Objetivo }) {
  const pct = Math.min(100, Math.round((meta.acumulado / meta.objetivo) * 100));
  const faltan = Math.max(0, meta.objetivo - meta.acumulado);
  const aportesMensuales = meta.aportesMensuales ?? 0;

  // Calcular meses necesarios al ritmo actual
  const mesesNecesarios =
    aportesMensuales > 0 ? Math.ceil(faltan / aportesMensuales) : 0;

  // Calcular fecha proyectada
  let fechaProyectada = "";
  if (mesesNecesarios > 0) {
    const fecha = new Date();
    fecha.setMonth(fecha.getMonth() + mesesNecesarios);
    fechaProyectada = formatFecha(fecha, true);
  }

  // Calcular ritmo
  let ritmo: "optimo" | "bien" | "en_riesgo" = "bien";
  if (meta.fechaObjetivo && aportesMensuales > 0) {
    const hoy = new Date();
    const fechaObj = new Date(meta.fechaObjetivo);
    const mesesDisponibles = Math.max(
      1,
      Math.ceil(
        (fechaObj.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24 * 30),
      ),
    );
    const cuotaNecesaria = faltan / mesesDisponibles;
    if (aportesMensuales >= cuotaNecesaria * 1.1) ritmo = "optimo";
    else if (aportesMensuales >= cuotaNecesaria * 0.9) ritmo = "bien";
    else ritmo = "en_riesgo";
  }

  const ritmoConfig = {
    optimo: { label: "Óptimo", variant: "positive" as const, icon: "🚀" },
    bien: { label: "Bien", variant: "primary" as const, icon: "👍" },
    en_riesgo: { label: "En riesgo", variant: "negative" as const, icon: "⚠️" },
  }[ritmo];

  // Generar datos de proyección
  const serie = meta.serieProgreso ?? [];
  const mesesFuturos = Math.min(mesesNecesarios, 12);
  const proyeccion: { mes: string; actual?: number; proyectado?: number }[] = [];

  // Datos reales
  for (const p of serie) {
    proyeccion.push({ mes: p.mes, actual: p.monto });
  }

  // Datos proyectados
  const meses = ["Ago", "Sep", "Oct", "Nov", "Dic", "Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul"];
  let montoProyectado = meta.acumulado;
  for (let i = 0; i < mesesFuturos && i < meses.length; i++) {
    montoProyectado = Math.min(
      meta.objetivo,
      montoProyectado + aportesMensuales,
    );
    proyeccion.push({ mes: meses[i], proyectado: montoProyectado });
  }

  // Punto de unión
  if (serie.length > 0 && proyeccion.length > serie.length) {
    proyeccion[serie.length - 1].proyectado = meta.acumulado;
  }

  // Calcular promedio real
  const aportes = meta.aportes ?? [];
  const promedioReal =
    aportes.length > 0
      ? Math.round(aportes.reduce((s, a) => s + a.monto, 0) / aportes.length)
      : 0;

  return (
    <div className="space-y-4">
      {/* Gráfico de proyección */}
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold">Proyección</h3>
          <Badge variant={ritmoConfig.variant} size="sm">
            {ritmoConfig.icon} {ritmoConfig.label}
          </Badge>
        </div>

        {proyeccion.length > 0 ? (
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={proyeccion}
                margin={{ top: 4, right: 4, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="gradActual" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor={`var(--${meta.color})`}
                      stopOpacity={0.3}
                    />
                    <stop
                      offset="100%"
                      stopColor={`var(--${meta.color})`}
                      stopOpacity={0.02}
                    />
                  </linearGradient>
                  <linearGradient id="gradProy" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor="var(--positive)"
                      stopOpacity={0.15}
                    />
                    <stop
                      offset="100%"
                      stopColor="var(--positive)"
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
                <ReferenceLine
                  y={meta.objetivo}
                  stroke="var(--muted-foreground)"
                  strokeDasharray="4 4"
                  strokeOpacity={0.5}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                  formatter={(val: any, name: any) => [
                    `RD$ ${Number(val).toLocaleString("es-DO")}`,
                    name === "actual" ? "Actual" : "Proyectado",
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="actual"
                  stroke={`var(--${meta.color})`}
                  strokeWidth={2.5}
                  fill="url(#gradActual)"
                  connectNulls={false}
                  dot={{ r: 3, fill: `var(--${meta.color})`, strokeWidth: 0 }}
                />
                <Area
                  type="monotone"
                  dataKey="proyectado"
                  stroke="var(--positive)"
                  strokeWidth={2}
                  strokeDasharray="6 3"
                  fill="url(#gradProy)"
                  connectNulls={false}
                  dot={{ r: 2, fill: "var(--positive)", strokeWidth: 0 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
            No hay datos suficientes para proyectar.
          </div>
        )}
      </Card>

      {/* Indicadores */}
      <div className="grid grid-cols-2 gap-2">
        <Card className="p-3">
          <p className="text-[11px] font-medium text-muted-foreground">
            Aporte mensual
          </p>
          <Money
            monto={aportesMensuales}
            decimales={false}
            className="text-sm font-bold text-positive"
          />
        </Card>
        <Card className="p-3">
          <p className="text-[11px] font-medium text-muted-foreground">
            Promedio real
          </p>
          <Money
            monto={promedioReal}
            decimales={false}
            className="text-sm font-bold"
          />
        </Card>
      </div>

      {/* Predicción */}
      <Card className="border-positive/25 bg-positive-subtle p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-positive text-positive-foreground">
            <ArrowUpRight className="size-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-positive">Próxima meta</p>
            <p className="text-xs leading-relaxed text-foreground/80">
              {ritmo === "optimo"
                ? `Si mantienes el ritmo, alcanzarás tu meta ${mesesNecesarios > 0 ? `${mesesNecesarios} meses` : ""} antes de lo previsto.`
                : ritmo === "bien"
                  ? "Si mantienes tu ahorro mensual, lograrás tu meta en la fecha prevista."
                  : "Necesitas aumentar tu ahorro mensual para alcanzar tu meta a tiempo."}
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
