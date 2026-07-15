"use client";

import { CalendarDays, Clock, CircleDollarSign, TrendingUp, ArrowUpRight, ArrowDownLeft } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { formatFecha } from "@/lib/format";
import type { Objetivo } from "@/lib/demo-data";

/**
 * Donut SVG circular para el progreso de la meta (solo modo Avanzado).
 */
function DonutProgreso({
  pct,
  color,
  acumulado,
  objetivo,
}: {
  pct: number;
  color: string;
  acumulado: number;
  objetivo: number;
}) {
  const r = 60;
  const c = 2 * Math.PI * r;
  const dash = (pct / 100) * c;

  return (
    <div className="relative flex items-center justify-center">
      <svg viewBox="0 0 140 140" className="size-36">
        <circle
          cx="70" cy="70" r={r}
          fill="none" stroke="var(--muted)" strokeWidth="10"
        />
        <circle
          cx="70" cy="70" r={r}
          fill="none"
          stroke={`var(--${color})`}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c - dash}`}
          strokeDashoffset={c / 4}
          className="transition-all duration-700"
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="tabular text-2xl font-extrabold">{pct}%</span>
        <span className="text-[11px] font-medium text-muted-foreground">
          Completado
        </span>
      </div>
    </div>
  );
}

/**
 * Stat card individual con ícono.
 */
function StatCard({
  icono,
  etiqueta,
  valor,
}: {
  icono: React.ReactNode;
  etiqueta: string;
  valor: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        {icono}
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-muted-foreground">
          {etiqueta}
        </p>
        <div className="text-sm font-bold">{valor}</div>
      </div>
    </div>
  );
}

/**
 * Tab Resumen del detalle de meta.
 * Normal: Barra de progreso + stats + resumen textual.
 * Avanzado: Donut SVG + stats expandidos (6 KPIs) + badge de fecha/tiempo.
 */
export function MetaDetailResumen({
  meta,
  esAvanzado,
}: {
  meta: Objetivo;
  esAvanzado: boolean;
}) {
  const pct = Math.min(100, Math.round((meta.acumulado / meta.objetivo) * 100));
  const faltan = Math.max(0, meta.objetivo - meta.acumulado);

  // Calcular tiempo restante
  let tiempoRestante = "—";
  let mesesRestantes = 0;
  if (meta.fechaObjetivo) {
    const hoy = new Date();
    const fecha = new Date(meta.fechaObjetivo);
    const diffMs = fecha.getTime() - hoy.getTime();
    mesesRestantes = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24 * 30)));
    const años = Math.floor(mesesRestantes / 12);
    const meses = mesesRestantes % 12;
    tiempoRestante = años > 0
      ? `${años} año${años > 1 ? "s" : ""}, ${meses} mes${meses !== 1 ? "es" : ""}`
      : `${meses} mes${meses !== 1 ? "es" : ""}`;
  }

  // Calcular stats avanzados
  const totalAportes = meta.aportes?.reduce((s, a) => s + a.monto, 0) ?? 0;
  const numAportes = meta.aportes?.length ?? 0;
  const promedioMensual = numAportes > 0 ? Math.round(totalAportes / numAportes) : 0;
  const mayorAporte = meta.aportes?.length
    ? Math.max(...meta.aportes.map((a) => a.monto))
    : 0;
  const menorAporte = meta.aportes?.length
    ? Math.min(...meta.aportes.map((a) => a.monto))
    : 0;

  // Mensaje motivacional
  const mensajeMotivacional = pct >= 75
    ? "¡Estás muy cerca! Mantén el ritmo y alcanzarás tu meta pronto."
    : pct >= 50
      ? "Vas por buen camino. Si mantienes tu ahorro mensual, lograrás tu meta en la fecha prevista."
      : pct >= 25
        ? "Buen inicio. Mantén la disciplina y verás los resultados."
        : "Cada aporte cuenta. ¡Sigue adelante!";

  return (
    <div className="space-y-4">
      {/* Sección principal: progreso */}
      {esAvanzado ? (
        /* Avanzado: Donut + montos a los lados */
        <Card className="p-5">
          <h3 className="mb-3 text-sm font-bold text-muted-foreground">
            Progreso de la meta
          </h3>
          <div className="flex items-center justify-center gap-6">
            <DonutProgreso
              pct={pct}
              color={meta.color}
              acumulado={meta.acumulado}
              objetivo={meta.objetivo}
            />
            <div className="space-y-2">
              <div>
                <Money
                  monto={meta.acumulado}
                  decimales={false}
                  className="block text-xl font-extrabold text-positive"
                />
                <p className="text-xs text-muted-foreground">
                  de{" "}
                  <Money
                    monto={meta.objetivo}
                    decimales={false}
                    className="text-xs"
                  />
                </p>
              </div>
              <div className="border-t border-border pt-2">
                <p className="text-xs text-muted-foreground">Faltan</p>
                <Money
                  monto={faltan}
                  decimales={false}
                  className="text-sm font-bold"
                />
              </div>
            </div>
          </div>
          {meta.fechaObjetivo && (
            <div className="mt-3 flex items-center justify-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <CalendarDays className="size-3.5" />
                Fecha objetivo: {formatFecha(meta.fechaObjetivo, true)}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="size-3.5" />
                {tiempoRestante} restantes
              </span>
            </div>
          )}
        </Card>
      ) : (
        /* Normal: barra + cifras */
        <Card className="p-5">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Progreso actual
            </span>
            <span className="tabular text-2xl font-extrabold text-positive">
              {pct}%
            </span>
          </div>
          <div>
            <Money
              monto={meta.acumulado}
              decimales={false}
              className="text-xl font-extrabold"
            />
            <p className="text-xs text-muted-foreground">
              de{" "}
              <Money
                monto={meta.objetivo}
                decimales={false}
                className="text-xs"
              />
            </p>
          </div>
          <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full transition-[width] duration-700"
              style={{ width: `${pct}%`, background: `var(--${meta.color})` }}
            />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Faltan{" "}
            <Money
              monto={faltan}
              decimales={false}
              className="text-xs font-semibold text-foreground"
            />{" "}
            para alcanzar tu meta
          </p>
        </Card>
      )}

      {/* Stats */}
      {esAvanzado ? (
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold">Estadísticas</h3>
            <button
              type="button"
              className="text-xs font-semibold text-positive hover:underline"
            >
              Ver más
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <StatCard
              icono={<CircleDollarSign className="size-4" />}
              etiqueta="Ahorro mensual"
              valor={<Money monto={meta.aportesMensuales ?? 0} decimales={false} className="text-sm" />}
            />
            <StatCard
              icono={<TrendingUp className="size-4" />}
              etiqueta="Total aportes"
              valor={<Money monto={totalAportes} decimales={false} className="text-sm" />}
            />
            <StatCard
              icono={<ArrowUpRight className="size-4" />}
              etiqueta="Promedio mensual"
              valor={<Money monto={promedioMensual} decimales={false} className="text-sm" />}
            />
            <StatCard
              icono={<ArrowDownLeft className="size-4" />}
              etiqueta="Mayor aporte"
              valor={<Money monto={mayorAporte} decimales={false} className="text-sm" />}
            />
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <StatCard
            icono={<CircleDollarSign className="size-4" />}
            etiqueta="Meta total"
            valor={<Money monto={meta.objetivo} decimales={false} className="text-sm" />}
          />
          <StatCard
            icono={<CalendarDays className="size-4" />}
            etiqueta="Fecha objetivo"
            valor={
              meta.fechaObjetivo
                ? formatFecha(meta.fechaObjetivo, true)
                : "Continua"
            }
          />
          <StatCard
            icono={<CircleDollarSign className="size-4" />}
            etiqueta="Ahorro mensual"
            valor={<Money monto={meta.aportesMensuales ?? 0} decimales={false} className="text-sm" />}
          />
          <StatCard
            icono={<Clock className="size-4" />}
            etiqueta="Tiempo restante"
            valor={tiempoRestante}
          />
        </div>
      )}

      {/* Resumen textual */}
      <Card className="p-4">
        <h3 className="mb-1 text-sm font-bold">Resumen</h3>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {mensajeMotivacional}
        </p>
      </Card>
    </div>
  );
}
