"use client";

import { useState } from "react";
import { 
  TrendingUp, 
  CalendarDays, 
  Clock, 
  ArrowUpRight, 
  ArrowDownLeft, 
  ShieldCheck, 
  Sparkles, 
  AlertCircle, 
  Plus, 
  Minus,
  Flame,
  Info
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Money } from "@/components/ui/money";
import { formatFecha } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Objetivo } from "@/lib/demo-data";
import {
  ComposedChart,
  Area,
  Line,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";

/**
 * Tab Proyecciones del detalle de meta (solo modo Avanzado).
 * Reconstruido con analíticas de la más alta calidad, simulador interactivo,
 * gráficos compuestos (Doble curva y barra de aportes) y línea de hitos.
 */
export function MetaDetailProyecciones({ meta }: { meta: Objetivo }) {
  const [vista, setVista] = useState<"proyeccion" | "aportes">("proyeccion");
  const [simulatedIncrease, setSimulatedIncrease] = useState(0);

  const pct = Math.min(100, Math.round((meta.acumulado / meta.objetivo) * 100));
  const faltan = Math.max(0, meta.objetivo - meta.acumulado);
  const planAhorro = meta.aportesMensuales ?? 0;

  // Calcular tendencia de ahorro mensual real basado en el histórico
  const serie = meta.serieProgreso ?? [];
  const ultimoMontoReal = meta.acumulado;
  const primerMontoReal = serie[0]?.monto ?? 0;
  const mesesTranscurridos = Math.max(1, serie.length - 1);
  const ahorroMensualReal = Math.round((ultimoMontoReal - primerMontoReal) / mesesTranscurridos);
  
  // Ritmo real de ahorro (evitamos división por cero o números negativos)
  const ritmoReal = ahorroMensualReal > 0 ? ahorroMensualReal : planAhorro || 1;

  // Calcular meses necesarios en base a cada ritmo
  const mesesPlan = planAhorro > 0 ? Math.ceil(faltan / planAhorro) : 0;
  const mesesReal = ritmoReal > 0 ? Math.ceil(faltan / ritmoReal) : 0;

  // Función para calcular meses futuros y sus nombres
  const getFechaFutura = (meses: number) => {
    if (meses <= 0) return "Alcanzada";
    const hoy = new Date();
    hoy.setMonth(hoy.getMonth() + meses);
    return formatFecha(hoy, true);
  };

  const fechaProyectadaPlan = getFechaFutura(mesesPlan);
  const fechaProyectadaReal = getFechaFutura(mesesReal);
  const diffMeses = mesesPlan - mesesReal;

  // Estado del ritmo
  let ritmoEstado: "optimo" | "bien" | "en_riesgo" = "bien";
  if (ritmoReal >= planAhorro * 1.1) ritmoEstado = "optimo";
  else if (ritmoReal >= planAhorro * 0.9) ritmoEstado = "bien";
  else ritmoEstado = "en_riesgo";

  const ritmoConfig = {
    optimo: { label: "Acelerado", variant: "positive" as const, icon: "⚡" },
    bien: { label: "En fecha", variant: "primary" as const, icon: "✓" },
    en_riesgo: { label: "Retrasado", variant: "negative" as const, icon: "⚠️" },
  }[ritmoEstado];

  // ── GENERACIÓN DE DATOS DEL GRÁFICO DE PROYECCIÓN ──
  const proyeccionData: { mes: string; actual?: number; planificado?: number; tendencia?: number }[] = [];
  const mesesLabels = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const ultimoMesRealIdx = serie.length - 1;

  // 1. Histórico real
  for (const p of serie) {
    proyeccionData.push({ mes: p.mes, actual: p.monto });
  }

  // 2. Proyección futura
  let montoPlanificado = ultimoMontoReal;
  let montoTendencia = ultimoMontoReal;

  if (serie.length > 0) {
    proyeccionData[ultimoMesRealIdx].planificado = ultimoMontoReal;
    proyeccionData[ultimoMesRealIdx].tendencia = ultimoMontoReal;
  }

  const limiteFuturo = Math.min(Math.max(mesesPlan, mesesReal, 6), 12);
  for (let i = 1; i <= limiteFuturo; i++) {
    const mesNombre = mesesLabels[(ultimoMesRealIdx + i) % 12];
    montoPlanificado = Math.min(meta.objetivo, montoPlanificado + planAhorro);
    montoTendencia = Math.min(meta.objetivo, montoTendencia + ritmoReal);

    proyeccionData.push({
      mes: mesNombre,
      planificado: montoPlanificado,
      tendencia: montoTendencia,
    });
  }

  // ── GENERACIÓN DE DATOS DEL GRÁFICO DE APORTES MENSUALES ──
  const aportesData = serie.map((item, index) => {
    const prevMonto = index > 0 ? serie[index - 1].monto : 0;
    const aportadoEnMes = Math.max(0, item.monto - prevMonto);
    return {
      mes: item.mes,
      aportado: aportadoEnMes,
      planificado: planAhorro,
    };
  });

  // ── CÁLCULO DE INTERACTIVIDAD DEL SIMULADOR ──
  const simulatedMonthly = planAhorro + simulatedIncrease;
  const simulatedMonthsLeft = simulatedMonthly > 0 ? Math.ceil(faltan / simulatedMonthly) : 0;
  const simulatedCompletionDate = getFechaFutura(simulatedMonthsLeft);
  const simulatedSavedMonths = mesesReal - simulatedMonthsLeft;

  // ── CÁLCULO DE HITOS DE LA META ──
  const hitos = [
    { pct: 25, monto: Math.round(meta.objetivo * 0.25) },
    { pct: 50, monto: Math.round(meta.objetivo * 0.5) },
    { pct: 75, monto: Math.round(meta.objetivo * 0.75) },
    { pct: 100, monto: meta.objetivo },
  ].map((hito) => {
    const alcanzado = meta.acumulado >= hito.monto;
    let fechaEst = "";

    if (alcanzado) {
      // Intentar buscar en la serieProgreso cuándo se cruzó ese monto
      const index = serie.findIndex((p) => p.monto >= hito.monto);
      fechaEst = index !== -1 ? serie[index].mes : "Logrado";
    } else {
      // Calcular cuántos meses le tomaría a la tendencia real
      const restanteParaHito = hito.monto - meta.acumulado;
      const mesesEst = Math.ceil(restanteParaHito / ritmoReal);
      fechaEst = getFechaFutura(mesesEst).split(" ").slice(1).join(" "); // ej: "Sep 2026"
    }

    return { ...hito, alcanzado, fechaEst };
  });

  // Consistencia de ahorro (porcentaje de meses históricos en los que se aportó algo)
  const mesesAportados = aportesData.filter((d) => d.aportado > 0).length;
  const consistencia = Math.round((mesesAportados / Math.max(1, serie.length)) * 100);

  return (
    <div className="space-y-4">
      {/* Botones de Selección de Vista */}
      <div className="flex rounded-xl bg-muted p-1">
        <button
          type="button"
          onClick={() => setVista("proyeccion")}
          className={cn(
            "flex-1 rounded-lg py-2 text-center text-xs font-bold transition-all",
            vista === "proyeccion"
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          Progreso y Proyección
        </button>
        <button
          type="button"
          onClick={() => setVista("aportes")}
          className={cn(
            "flex-1 rounded-lg py-2 text-center text-xs font-bold transition-all",
            vista === "aportes"
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          Aportes por Mes
        </button>
      </div>

      {/* Gráfico Principal */}
      <Card className="p-4">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-foreground">
              {vista === "proyeccion" ? "Simulación y Proyecciones" : "Comportamiento Mensual"}
            </h3>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              {vista === "proyeccion"
                ? "Análisis predictivo de la meta final en el tiempo"
                : "Ahorro real depositado por mes vs. cuota planificada"}
            </p>
          </div>
          {vista === "proyeccion" && (
            <Badge variant={ritmoConfig.variant} size="sm" className="px-2.5 py-0.5 font-bold">
              {ritmoConfig.icon} {ritmoConfig.label}
            </Badge>
          )}
        </div>

        {/* Renderizado de Gráficos */}
        <div className="h-56 w-full">
          {vista === "proyeccion" ? (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={proyeccionData}
                margin={{ top: 8, right: 8, left: -10, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="colorActual" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={`var(--${meta.color})`} stopOpacity={0.25} />
                    <stop offset="95%" stopColor={`var(--${meta.color})`} stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="mes"
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)", fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)", fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) =>
                    v >= 1000000 ? `${(v / 1000000).toFixed(1)}M` : v >= 1000 ? `${Math.round(v / 1000)}K` : String(v)
                  }
                  width={38}
                />
                <ReferenceLine
                  y={meta.objetivo}
                  stroke="var(--muted-foreground)"
                  strokeDasharray="4 4"
                  strokeOpacity={0.7}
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
                    const labels = {
                      actual: "Historial Real",
                      planificado: "Proyección Plan",
                      tendencia: "Tendencia Real"
                    };
                    return [`RD$ ${Number(val).toLocaleString("es-DO")}`, labels[name as keyof typeof labels]];
                  }}
                />
                {/* Área Histórica */}
                <Area
                  type="monotone"
                  dataKey="actual"
                  stroke={`var(--${meta.color})`}
                  strokeWidth={2.5}
                  fill="url(#colorActual)"
                  connectNulls
                  dot={{ r: 3, fill: `var(--${meta.color})`, strokeWidth: 0 }}
                />
                {/* Línea Planificada */}
                <Line
                  type="monotone"
                  dataKey="planificado"
                  stroke="var(--muted-foreground)"
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                  dot={false}
                  connectNulls
                />
                {/* Línea Tendencia Real */}
                <Line
                  type="monotone"
                  dataKey="tendencia"
                  stroke="var(--positive)"
                  strokeWidth={2.5}
                  strokeDasharray="4 3"
                  dot={false}
                  connectNulls
                />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={aportesData}
                margin={{ top: 8, right: 8, left: -10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="mes"
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)", fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)", fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) =>
                    v >= 1000 ? `${Math.round(v / 1000)}K` : String(v)
                  }
                  width={38}
                />
                <ReferenceLine
                  y={planAhorro}
                  stroke="var(--primary)"
                  strokeDasharray="5 5"
                  strokeWidth={1.5}
                  strokeOpacity={0.8}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                  formatter={(val: any, name: any) => [
                    `RD$ ${Number(val).toLocaleString("es-DO")}`,
                    name === "aportado" ? "Ahorro Real" : "Cuota Objetivo"
                  ]}
                />
                <Bar
                  dataKey="aportado"
                  fill={`var(--${meta.color})`}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={30}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Leyenda Gráficos */}
        <div className="mt-3 flex justify-center gap-4 text-[10px] font-bold text-muted-foreground">
          {vista === "proyeccion" ? (
            <>
              <span className="flex items-center gap-1">
                <span className="size-2 rounded-full" style={{ backgroundColor: `var(--${meta.color})` }} />
                Historial Real
              </span>
              <span className="flex items-center gap-1">
                <span className="h-0.5 w-3 border-t-2 border-dashed border-muted-foreground" />
                Plan Oficial
              </span>
              <span className="flex items-center gap-1">
                <span className="h-0.5 w-3 border-t-2 border-dashed border-positive" />
                Tendencia Real
              </span>
            </>
          ) : (
            <>
              <span className="flex items-center gap-1">
                <span className="size-2 rounded-lg" style={{ backgroundColor: `var(--${meta.color})` }} />
                Ahorrado en el Mes
              </span>
              <span className="flex items-center gap-1">
                <span className="h-0.5 w-3 border-t-2 border-dashed border-primary" />
                Cuota Planificada (RD$ {planAhorro.toLocaleString("es-DO")})
              </span>
            </>
          )}
        </div>
      </Card>

      {/* Métricas Avanzadas de Proyección */}
      <div className="grid grid-cols-2 gap-2">
        <Card className="p-3">
          <p className="text-[10px] font-semibold text-muted-foreground">Ahorro mensual real</p>
          <div className="flex items-baseline gap-1 mt-0.5">
            <Money monto={ritmoReal} decimales={false} className="text-sm font-extrabold text-foreground" />
            <span className="text-[9px] text-muted-foreground font-medium">/mes</span>
          </div>
        </Card>
        <Card className="p-3">
          <p className="text-[10px] font-semibold text-muted-foreground">Consistencia histórica</p>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="text-sm font-extrabold text-foreground">{consistencia}%</span>
            <span className="text-[9px] font-bold text-positive flex items-center gap-0.5">
              <ShieldCheck className="size-3" /> Frecuente
            </span>
          </div>
        </Card>
        <Card className="p-3">
          <p className="text-[10px] font-semibold text-muted-foreground">Brecha mensual</p>
          <div className="flex items-center gap-1 mt-0.5">
            {ritmoReal >= planAhorro ? (
              <span className="text-xs font-bold text-positive flex items-center gap-0.5">
                <ArrowUpRight className="size-3.5" /> +RD$ {(ritmoReal - planAhorro).toLocaleString("es-DO")}
              </span>
            ) : (
              <span className="text-xs font-bold text-negative flex items-center gap-0.5">
                <ArrowDownLeft className="size-3.5" /> -RD$ {(planAhorro - ritmoReal).toLocaleString("es-DO")}
              </span>
            )}
            <span className="text-[9px] text-muted-foreground">vs plan</span>
          </div>
        </Card>
        <Card className="p-3">
          <p className="text-[10px] font-semibold text-muted-foreground">Fecha proyectada</p>
          <span className="text-xs font-extrabold text-foreground mt-0.5 block truncate">
            {fechaProyectadaReal}
          </span>
        </Card>
      </div>

      {/* Simulador Interactivo de Escenarios */}
      <Card className="p-4 border-primary/20 bg-primary/5">
        <div className="mb-3 flex items-start gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="size-4.5" />
          </span>
          <div>
            <h4 className="text-xs font-extrabold text-foreground">Simulador de Ahorro</h4>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              Calcula cómo cambia la fecha objetivo si aportas un poco más al mes
            </p>
          </div>
        </div>

        {/* Control del Simulador */}
        <div className="flex items-center justify-between rounded-xl border border-border bg-card p-2 shadow-sm">
          <button
            type="button"
            onClick={() => setSimulatedIncrease((v) => Math.max(0, v - 1000))}
            className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
          >
            <Minus className="size-4" />
          </button>
          <div className="text-center">
            <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">
              Simular Ahorro
            </span>
            <div className="flex items-baseline justify-center gap-1">
              <Money monto={simulatedMonthly} decimales={false} className="text-sm font-extrabold text-primary" />
              <span className="text-[9px] text-muted-foreground">/mes</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSimulatedIncrease((v) => v + 1000)}
            className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
          >
            <Plus className="size-4" />
          </button>
        </div>

        {/* Resultados de Simulación */}
        <div className="mt-3 rounded-lg bg-card/60 p-2.5 text-xs text-muted-foreground border border-border/40">
          {simulatedIncrease === 0 ? (
            <p className="flex items-center gap-1.5 text-[11px] leading-relaxed">
              <Info className="size-3.5 text-muted-foreground shrink-0" />
              Presiona los botones para simular un aumento en tu cuota.
            </p>
          ) : (
            <p className="leading-relaxed">
              Si aumentas tu cuota a <Money monto={simulatedMonthly} decimales={false} className="inline text-foreground font-bold" /> al mes, lograrás tu meta el <span className="font-bold text-foreground">{simulatedCompletionDate}</span>.
              {simulatedSavedMonths > 0 ? (
                <span className="text-positive font-bold block mt-1">
                  ¡Te adelantas {simulatedSavedMonths} {simulatedSavedMonths === 1 ? "mes" : "meses"} de la tendencia actual!
                </span>
              ) : simulatedSavedMonths < 0 ? (
                <span className="text-negative font-bold block mt-1">
                  Retrasa la meta {Math.abs(simulatedSavedMonths)} meses del ritmo actual.
                </span>
              ) : (
                <span className="text-primary font-bold block mt-1">
                  Mantiene el mismo ritmo proyectado.
                </span>
              )}
            </p>
          )}
        </div>
      </Card>

      {/* Línea de Hitos y Logros (Milestones Timeline) */}
      <Card className="p-4">
        <h3 className="mb-3 text-xs font-extrabold text-foreground">Hitos de la Meta</h3>
        <div className="space-y-4 relative pl-4 border-l border-border/80 ml-2">
          {hitos.map((h, i) => (
            <div key={i} className="relative">
              {/* Punto indicador */}
              <span
                className={cn(
                  "absolute -left-[21px] top-0.5 flex size-3 items-center justify-center rounded-full border-2 bg-card",
                  h.alcanzado
                    ? "border-positive bg-positive-subtle"
                    : "border-muted-foreground"
                )}
              />
              <div className="flex items-start justify-between gap-2 text-xs">
                <div>
                  <p className={cn("font-bold", h.alcanzado ? "text-foreground" : "text-muted-foreground")}>
                    Hito {h.pct}%
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Monto objetivo: <Money monto={h.monto} decimales={false} className="text-[10px] font-semibold" />
                  </p>
                </div>
                <div className="text-right">
                  <span
                    className={cn(
                      "inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase",
                      h.alcanzado
                        ? "bg-positive-subtle text-positive"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {h.alcanzado ? "Alcanzado" : "Est. " + h.fechaEst}
                  </span>
                  {h.alcanzado && (
                    <p className="text-[9px] text-muted-foreground mt-0.5 font-semibold">
                      Logrado en {h.fechaEst}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Tarjeta de Análisis Final (Consejos) */}
      <Card className="p-4 border-border bg-card">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/10 text-orange-500">
            <Flame className="size-5" />
          </span>
          <div>
            <p className="text-xs font-extrabold text-foreground">Diagnóstico de Predictibilidad</p>
            <p className="text-[11px] leading-relaxed text-muted-foreground mt-1.5">
              {ritmoEstado === "optimo"
                ? `¡Excelente desempeño! Tu tendencia actual de ahorro te permitirá cumplir la meta ${diffMeses} meses antes de lo planificado. Si sigues así, no requieres cuotas extraordinarias.`
                : ritmoEstado === "bien"
                  ? `Vas bien alineado. Sigues las directrices de tu plan y vas a terminar justo a tiempo. Un aporte extra de aguinaldo o bono aceleraría considerablemente la fecha.`
                  : `Tu ritmo mensual está retrasado en un ${Math.round(((planAhorro - ritmoReal) / planAhorro) * 100)}% respecto al plan. Para evitar demoras, te sugerimos ajustar tu presupuesto simulando un aumento de al menos RD$ ${(planAhorro - ritmoReal).toLocaleString("es-DO")} en el simulador.`}
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
