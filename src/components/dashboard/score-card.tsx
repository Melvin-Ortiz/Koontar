"use client";

import Link from "next/link";
import { ArrowRight, ArrowUp, ArrowDown, Info } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { useCountUp } from "@/lib/use-count-up";
import type { ScoreSalud } from "@/lib/kpi";

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export interface ScoreCardProps {
  salud: ScoreSalud;
  seriePuntos?: { mes: string; valor: number }[];
}

/**
 * Tarjeta hero del dashboard: muestra el score de salud financiera calculado
 * dinámicamente según datos reales.
 */
export function ScoreCard({ salud, seriePuntos }: ScoreCardProps) {
  const score = salud.score;
  const etiqueta = salud.etiqueta;
  const mensaje = salud.mensaje;
  const deltaVsMesAnterior = salud.deltaVsMesAnterior;

  // Gráfico honesto: mostrar puntos reales de los meses transcurridos
  const ahora = new Date();
  const mesActualNombre = MESES[ahora.getMonth()];

  const serieVisible = seriePuntos && seriePuntos.length > 0
    ? seriePuntos
    : [{ mes: mesActualNombre, valor: score }];

  const scoreAnimado = useCountUp(score, 1100);

  return (
    <section className="navy-surface relative overflow-hidden rounded-2xl p-4 shadow-lg sm:p-6">
      {/* Glow ambiental */}
      <div
        className="pointer-events-none absolute -right-10 -top-16 size-56 rounded-full bg-positive/25 blur-3xl"
        style={{ animation: "pulse-glow 5s ease-in-out infinite" }}
      />
      <div
        className="pointer-events-none absolute -bottom-20 -left-10 size-48 rounded-full bg-primary/20 blur-3xl"
        style={{ animation: "pulse-glow 6.5s ease-in-out infinite 1.2s" }}
      />

      <div className="relative">
        <div className="flex items-start justify-between gap-3">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-navy-foreground/90 sm:text-sm">
            Salud financiera
            <Info className="size-3.5 text-navy-muted" />
          </p>
          {deltaVsMesAnterior !== 0 && (
            <span
              className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-white/10 px-2 py-1 text-[11px] font-bold sm:text-xs ${
                deltaVsMesAnterior > 0 ? "text-positive" : "text-negative"
              }`}
            >
              {deltaVsMesAnterior > 0 ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />}
              {Math.abs(deltaVsMesAnterior)} pts
            </span>
          )}
        </div>

        <div className="mt-3.5 flex items-stretch gap-3 sm:mt-4 sm:gap-5">
          {/* Izquierda: anillo + estado + CTA */}
          <div className="flex w-[148px] shrink-0 flex-col justify-between sm:w-[190px]">
            <div className="flex items-center gap-2.5">
              <ScoreRing animado={scoreAnimado} />
              <div className="min-w-0 flex-1">
                <p className="text-base font-extrabold leading-tight text-positive sm:text-xl">
                  {etiqueta}
                </p>
                <p className="text-[11px] leading-tight text-navy-muted sm:text-sm">
                  {mensaje}
                </p>
              </div>
            </div>
            <Link
              href="/reportes"
              className="mt-2.5 flex w-fit items-center gap-1 whitespace-nowrap rounded-full bg-white/10 px-2.5 py-1.5 text-[10.5px] font-semibold text-navy-foreground transition-colors hover:bg-white/15 sm:mt-3 sm:px-3 sm:text-xs"
            >
              Ver análisis
              <ArrowRight className="size-3 sm:size-3.5" />
            </Link>
          </div>

          {/* Derecha: mini-gráfico con eje Y y punto/serie real */}
          <div className="animate-slide-up h-[116px] min-w-0 flex-1 sm:h-[136px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={serieVisible} margin={{ top: 10, right: 4, left: 0, bottom: 4 }}>
                <defs>
                  <linearGradient id="score-area" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--positive)" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="var(--positive)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="color-mix(in oklch, white 12%, transparent)"
                  strokeDasharray="3 4"
                  vertical
                  horizontal
                />
                <XAxis
                  dataKey="mes"
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                  padding={{ left: 4, right: 4 }}
                  tick={{ fontSize: 9, fill: "var(--navy-muted)" }}
                  dy={4}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={26}
                  interval={0}
                  ticks={[0, 25, 50, 75, 100]}
                  domain={[0, 100]}
                  tick={{ fontSize: 9, fill: "var(--navy-muted)" }}
                />
                <Area
                  type="monotone"
                  dataKey="valor"
                  stroke="var(--positive)"
                  strokeWidth={2.25}
                  fill="url(#score-area)"
                  isAnimationActive
                  animationDuration={1200}
                  dot={{ r: 3, fill: "var(--positive)", strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: "var(--positive)", stroke: "var(--navy)", strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/*
          Confianza del score. Va SIEMPRE, no solo cuando es baja: un espacio de
          dos años y uno de tres semanas mostraban hasta ahora su puntuación con
          idéntico aplomo, y esa equivalencia era la parte deshonesta. El score
          en sí no cambia con el historial — ver `calcularConfianzaScore`.
        */}
        <p className="mt-3 flex items-center gap-1.5 border-t border-white/10 pt-2.5 text-[10.5px] leading-tight text-navy-muted sm:text-[11px]">
          <span
            aria-hidden
            className={`size-1.5 shrink-0 rounded-full ${
              salud.confianza.nivel === "alta"
                ? "bg-positive"
                : salud.confianza.nivel === "media"
                  ? "bg-caution"
                  : "bg-navy-muted"
            }`}
          />
          {salud.confianza.mensaje}
        </p>
      </div>

      <style>{`
        @keyframes pulse-glow {
          0%, 100% { opacity: 0.55; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.12); }
        }
      `}</style>
    </section>
  );
}

function ScoreRing({ animado }: { animado: number }) {
  const size = 72;
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (animado / 100) * c;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="color-mix(in oklch, white 14%, transparent)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--positive)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="tabular text-xl font-extrabold sm:text-2xl">{Math.round(animado)}</span>
        <span className="mt-0.5 text-[9px] font-semibold text-navy-muted">/100</span>
      </div>
    </div>
  );
}

