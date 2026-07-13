import { ArrowUp, Info } from "lucide-react";
import { saludFinanciera } from "@/lib/demo-data";

/**
 * Tarjeta hero del dashboard (prototipo): superficie navy, anillo con el
 * score 0-100, etiqueta cualitativa y sparkline de la evolución. El score
 * compuesto es Fase 2 en el motor — aquí es presentación con dato demo.
 */
export function ScoreCard() {
  const { score, etiqueta, mensaje, deltaVsMesAnterior, serie } = saludFinanciera;

  return (
    <section className="navy-surface relative overflow-hidden rounded-2xl p-5 shadow-lg sm:p-6">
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
        <ScoreRing score={score} />

        <div className="min-w-0">
          <p className="text-xl font-extrabold text-positive sm:text-2xl">{etiqueta}</p>
          <p className="text-sm text-navy-muted">{mensaje}</p>
        </div>

        {/* Sparkline (se oculta en pantallas muy angostas para no apretar) */}
        <div className="ml-auto hidden h-16 w-32 min-[400px]:block sm:w-44">
          <Sparkline serie={serie} />
        </div>
      </div>
    </section>
  );
}

function ScoreRing({ score }: { score: number }) {
  const size = 96;
  const stroke = 8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (score / 100) * c;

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
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="tabular text-3xl font-extrabold">{score}</span>
        <span className="mt-0.5 text-[10px] font-semibold text-navy-muted">/100</span>
      </div>
    </div>
  );
}

function Sparkline({ serie }: { serie: number[] }) {
  const w = 176;
  const h = 64;
  const min = Math.min(...serie);
  const max = Math.max(...serie);
  const rango = max - min || 1;
  const paso = w / (serie.length - 1);
  const puntos = serie.map((v, i) => ({
    x: i * paso,
    y: h - 6 - ((v - min) / rango) * (h - 16),
  }));
  const linea = puntos.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const area = `${linea} L${w} ${h} L0 ${h} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-full w-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id="spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--positive)" stopOpacity="0.35" />
          <stop offset="100%" stopColor="var(--positive)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#spark-fill)" />
      <path d={linea} fill="none" stroke="var(--positive)" strokeWidth="2.5" strokeLinecap="round" />
      {puntos.filter((_, i) => i % 2 === 1).map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="2.5" fill="var(--positive)" />
      ))}
    </svg>
  );
}
