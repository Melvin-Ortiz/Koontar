"use client";

import { ArrowUp, Info } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { saludFinanciera } from "@/lib/demo-data";
import { useCountUp } from "@/lib/use-count-up";

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun"];

/**
 * Tarjeta hero del dashboard: superficie navy, anillo animado con el score
 * 0-100, etiqueta cualitativa y un mini-gráfico con cuadrícula + etiquetas de
 * mes debajo (no un sparkline decorativo escondido). Con vida: el número
 * cuenta hacia arriba, el anillo se dibuja, el fondo respira con un glow
 * sutil y el área del gráfico entra deslizándose.
 */
export function ScoreCard() {
  const { score, etiqueta, mensaje, deltaVsMesAnterior, serie } = saludFinanciera;
  const serieVisible = serie.slice(-6).map((v, i) => ({ mes: MESES[i], valor: v }));
  const scoreAnimado = useCountUp(score, 1100);

  return (
    <section className="navy-surface relative overflow-hidden rounded-2xl p-5 shadow-lg sm:p-6">
      {/* Glow ambiental — respira suavemente, le da "vida" a la superficie */}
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
          <p className="flex items-center gap-1.5 text-sm font-semibold text-navy-foreground/90">
            Salud financiera
            <Info className="size-3.5 text-navy-muted" />
          </p>
          <span className="flex shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-bold text-positive">
            <ArrowUp className="size-3.5" />
            {deltaVsMesAnterior} pts
            <span className="font-medium text-navy-muted">vs mayo</span>
          </span>
        </div>

        <div className="mt-4 flex items-center gap-4 sm:gap-6">
          <ScoreRing animado={scoreAnimado} />
          <div className="min-w-0">
            <p className="text-xl font-extrabold text-positive sm:text-2xl">{etiqueta}</p>
            <p className="text-sm text-navy-muted">{mensaje}</p>
          </div>
        </div>

        {/* Mini-gráfico con cuadrícula y meses — visible siempre, no oculto en móvil */}
        <div className="animate-slide-up mt-5 h-28 w-full sm:h-32">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={serieVisible} margin={{ top: 4, right: 8, left: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="score-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--positive)" stopOpacity={0.4} />
                  <stop offset="100%" stopColor="var(--positive)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke="color-mix(in oklch, white 13%, transparent)"
                strokeDasharray="3 4"
                vertical
                horizontal
              />
              <XAxis
                dataKey="mes"
                tickLine={false}
                axisLine={false}
                interval={0}
                padding={{ left: 6, right: 6 }}
                tick={{ fontSize: 10, fill: "var(--navy-muted)" }}
                dy={4}
              />
              <YAxis hide width={0} domain={["dataMin - 8", "dataMax + 8"]} />
              <Area
                type="monotone"
                dataKey="valor"
                stroke="var(--positive)"
                strokeWidth={2.5}
                fill="url(#score-area)"
                isAnimationActive
                animationDuration={1200}
                dot={{ r: 2.5, fill: "var(--positive)", strokeWidth: 0 }}
                activeDot={{ r: 4.5, fill: "var(--positive)", stroke: "var(--navy)", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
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
  const size = 96;
  const stroke = 8;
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
        <span className="tabular text-3xl font-extrabold">{Math.round(animado)}</span>
        <span className="mt-0.5 text-[10px] font-semibold text-navy-muted">/100</span>
      </div>
    </div>
  );
}
