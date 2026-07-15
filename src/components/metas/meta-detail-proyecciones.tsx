"use client";

import { TrendingUp, CalendarDays, Clock, ArrowUpRight, ArrowDownLeft } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Money } from "@/components/ui/money";
import { formatFecha } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Objetivo } from "@/lib/demo-data";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  ReferenceLine,
} from "recharts";

/**
 * Tab Proyecciones del detalle de meta (solo modo Avanzado).
 * Muestra un análisis predictivo real basado en el ritmo histórico real del usuario,
 * proyectando dos curvas (Planificada según cuota vs Tendencia real de aportes).
 */
export function MetaDetailProyecciones({ meta }: { meta: Objetivo }) {
  const pct = Math.min(100, Math.round((meta.acumulado / meta.objetivo) * 100));
  const faltan = Math.max(0, meta.objetivo - meta.acumulado);
  const planAhorro = meta.aportesMensuales ?? 0;

  // Calcular tendencia de ahorro mensual real basado en el histórico
  const serie = meta.serieProgreso ?? [];
  const ultimoMontoReal = meta.acumulado;
  const primerMontoReal = serie[0]?.monto ?? 0;
  const mesesTranscurridos = Math.max(1, serie.length - 1);
  // Ritmo real = cambio acumulado en los meses transcurridos
  const ahorroMensualReal = Math.round((ultimoMontoReal - primerMontoReal) / mesesTranscurridos);
  
  // Ritmo final utilizado para proyección (evitar división por cero o ritmos negativos)
  const ritmoReal = ahorroMensualReal > 0 ? ahorroMensualReal : planAhorro || 1;

  // Calcular meses necesarios en base a cada ritmo
  const mesesPlan = planAhorro > 0 ? Math.ceil(faltan / planAhorro) : 0;
  const mesesReal = ritmoReal > 0 ? Math.ceil(faltan / ritmoReal) : 0;

  // Calcular fechas estimadas
  const getFechaFutura = (meses: number) => {
    if (meses <= 0) return "Alcanzada";
    const hoy = new Date();
    hoy.setMonth(hoy.getMonth() + meses);
    return formatFecha(hoy, true);
  };

  const fechaProyectadaPlan = getFechaFutura(mesesPlan);
  const fechaProyectadaReal = getFechaFutura(mesesReal);
  const diffMeses = mesesPlan - mesesReal;

  // Clasificar el ritmo de ahorro real
  let ritmoEstado: "optimo" | "bien" | "en_riesgo" = "bien";
  if (ritmoReal >= planAhorro * 1.1) ritmoEstado = "optimo";
  else if (ritmoReal >= planAhorro * 0.9) ritmoEstado = "bien";
  else ritmoEstado = "en_riesgo";

  const ritmoConfig = {
    optimo: { label: "Acelerado", variant: "positive" as const, icon: "⚡" },
    bien: { label: "En fecha", variant: "primary" as const, icon: "✓" },
    en_riesgo: { label: "Retrasado", variant: "negative" as const, icon: "⚠️" },
  }[ritmoEstado];

  // Generar conjunto de datos unificados para el gráfico de doble curva
  const proyeccion: { mes: string; actual?: number; planificado?: number; tendencia?: number }[] = [];

  // 1. Cargar datos históricos reales
  for (const p of serie) {
    proyeccion.push({ mes: p.mes, actual: p.monto });
  }

  // 2. Proyectar hacia el futuro
  const mesesLabels = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const ultimoMesRealIdx = serie.length - 1;
  let montoPlanificado = ultimoMontoReal;
  let montoTendencia = ultimoMontoReal;

  // Conectar el primer punto de las proyecciones al último punto del histórico
  if (serie.length > 0) {
    proyeccion[ultimoMesRealIdx].planificado = ultimoMontoReal;
    proyeccion[ultimoMesRealIdx].tendencia = ultimoMontoReal;
  }

  const limiteFuturo = Math.min(Math.max(mesesPlan, mesesReal, 6), 12);

  for (let i = 1; i <= limiteFuturo; i++) {
    const mesNombre = mesesLabels[(ultimoMesRealIdx + i) % 12];
    montoPlanificado = Math.min(meta.objetivo, montoPlanificado + planAhorro);
    montoTendencia = Math.min(meta.objetivo, montoTendencia + ritmoReal);

    proyeccion.push({
      mes: mesNombre,
      planificado: montoPlanificado,
      tendencia: montoTendencia,
    });
  }

  return (
    <div className="space-y-4">
      {/* Gráfico de proyecciones */}
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold">Proyección de Ahorro</h3>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              Comparativa de proyecciones futuras vs. objetivo
            </p>
          </div>
          <Badge variant={ritmoConfig.variant} size="sm">
            {ritmoConfig.icon} {ritmoConfig.label}
          </Badge>
        </div>

        {proyeccion.length > 0 ? (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={proyeccion}
                margin={{ top: 8, right: 8, left: -10, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="colorActual" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={`var(--${meta.color})`} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={`var(--${meta.color})`} stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="mes"
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) =>
                    v >= 1000000 ? `${(v / 1000000).toFixed(1)}M` : v >= 1000 ? `${Math.round(v / 1000)}K` : String(v)
                  }
                  width={40}
                />
                <ReferenceLine
                  y={meta.objetivo}
                  stroke="var(--muted-foreground)"
                  strokeDasharray="4 4"
                  strokeOpacity={0.6}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                  formatter={(val: any, name: any) => {
                    const label = name === "actual" ? "Histórico Real" : name === "planificado" ? "Proyección Plan" : "Tendencia Real";
                    return [`RD$ ${Number(val).toLocaleString("es-DO")}`, label];
                  }}
                />
                {/* Histórico Real */}
                <Area
                  type="monotone"
                  dataKey="actual"
                  stroke={`var(--${meta.color})`}
                  strokeWidth={2.5}
                  fill="url(#colorActual)"
                  connectNulls
                  dot={{ r: 3, fill: `var(--${meta.color})`, strokeWidth: 0 }}
                />
                {/* Proyección Planificada */}
                <Area
                  type="monotone"
                  dataKey="planificado"
                  stroke="var(--muted-foreground)"
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                  fill="none"
                  connectNulls
                />
                {/* Tendencia Ahorro Real */}
                <Area
                  type="monotone"
                  dataKey="tendencia"
                  stroke="var(--positive)"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                  fill="none"
                  connectNulls
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
            No hay datos de progreso suficientes para proyectar.
          </div>
        )}

        {/* Leyenda manual */}
        <div className="mt-2.5 flex justify-center gap-4 text-[10px] font-medium text-muted-foreground">
          <span className="flex items-center gap-1">
            <span className="size-2 rounded-full" style={{ backgroundColor: `var(--${meta.color})` }} />
            Historial Real
          </span>
          <span className="flex items-center gap-1">
            <span className="h-0.5 w-3 border-t border-dashed border-muted-foreground" />
            Plan oficial
          </span>
          <span className="flex items-center gap-1">
            <span className="h-0.5 w-3 border-t border-dashed border-positive" />
            Tendencia Real
          </span>
        </div>
      </Card>

      {/* Indicadores Predictivos */}
      <div className="grid grid-cols-2 gap-2">
        <Card className="p-3">
          <span className="text-[10px] text-muted-foreground block font-medium">Ahorro mensual real</span>
          <Money monto={ritmoReal} decimales={false} className="text-sm font-bold text-foreground mt-0.5 block" />
        </Card>
        <Card className="p-3">
          <span className="text-[10px] text-muted-foreground block font-medium">Cumplimiento mensual</span>
          <span className={cn("text-sm font-bold mt-0.5 block", ritmoReal >= planAhorro ? "text-positive" : "text-negative")}>
            {Math.round((ritmoReal / (planAhorro || 1)) * 100)}% del plan
          </span>
        </Card>
        <Card className="p-3 col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[10px] text-muted-foreground block font-medium">Fecha de finalización proyectada</span>
              <span className="text-sm font-bold text-foreground mt-0.5 block">{fechaProyectadaReal}</span>
            </div>
            {diffMeses !== 0 && (
              <Badge variant={diffMeses > 0 ? "positive" : "negative"} size="sm">
                {diffMeses > 0 ? `🚀 ${diffMeses} meses antes` : `⚠️ ${Math.abs(diffMeses)} meses después`}
              </Badge>
            )}
            {diffMeses === 0 && (
              <Badge variant="primary" size="sm">
                ✓ En la fecha
              </Badge>
            )}
          </div>
        </Card>
      </div>

      {/* Análisis detallado de predicción */}
      <Card className="border-border bg-card p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Clock className="size-5" />
          </span>
          <div>
            <p className="text-sm font-bold">Análisis de la predicción</p>
            <p className="text-xs leading-relaxed text-muted-foreground mt-1">
              {ritmoEstado === "optimo"
                ? `¡Vas excelente! Tu ahorro mensual real (RD$ ${ritmoReal.toLocaleString("es-DO")}) supera el planificado. Esto te permitirá terminar la meta en ${fechaProyectadaReal}, adelantándote ${diffMeses} meses al plan original (${fechaProyectadaPlan}).`
                : ritmoEstado === "bien"
                  ? `Buen ritmo. Estás cumpliendo con las cuotas necesarias para alcanzar tu meta de RD$ ${meta.objetivo.toLocaleString("es-DO")} alrededor del ${fechaProyectadaReal} según el plan.`
                  : `Atención: Tu ahorro real promedio está por debajo del planificado. Al ritmo actual de RD$ ${ritmoReal.toLocaleString("es-DO")}/mes, completarás tu meta en ${fechaProyectadaReal}, lo que representa un retraso de ${Math.abs(diffMeses)} meses frente al objetivo planificado.`}
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
