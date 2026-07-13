import { Shield, Target, PiggyBank, Trophy } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Money } from "@/components/ui/money";
import { cn } from "@/lib/utils";
import { formatFecha } from "@/lib/format";
import type { Objetivo } from "@/lib/demo-data";

const TIPO_META = {
  fondo_emergencia: { icon: Shield, label: "Fondo protegido" },
  meta_compra: { icon: Target, label: "Meta" },
  sinking_fund: { icon: PiggyBank, label: "Ahorro programado" },
  reto_ahorro: { icon: Trophy, label: "Reto" },
} as const;

export function MetaCard({ meta }: { meta: Objetivo }) {
  const pct = Math.min(100, Math.round((meta.acumulado / meta.objetivo) * 100));
  const falta = Math.max(0, meta.objetivo - meta.acumulado);
  const { icon: Icon, label } = TIPO_META[meta.tipo];
  const color = `var(--${meta.color})`;

  return (
    <Card className="flex items-center gap-4 p-4 transition-shadow hover:shadow-md sm:p-5">
      <Ring pct={pct} color={color}>
        <Icon className="size-5" style={{ color }} />
      </Ring>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-bold">{meta.nombre}</p>
          {meta.enRiesgo && <Badge variant="caution" size="sm">En riesgo</Badge>}
        </div>
        <p className="truncate text-xs text-muted-foreground">{meta.paraQue}</p>

        <div className="mt-2 flex items-baseline justify-between gap-2">
          <p className="tabular text-sm">
            <Money monto={meta.acumulado} moneda={meta.moneda} decimales={false} className="font-bold" />
            <span className="text-muted-foreground"> / </span>
            <Money monto={meta.objetivo} moneda={meta.moneda} decimales={false} className="font-normal text-muted-foreground" />
          </p>
          <span className="text-xs font-medium text-muted-foreground">
            {meta.fechaObjetivo ? formatFecha(meta.fechaObjetivo, true) : label}
          </span>
        </div>
      </div>
    </Card>
  );
}

/** Anillo de progreso SVG. */
function Ring({
  pct,
  color,
  children,
  size = 60,
}: {
  pct: number;
  color: string;
  children: React.ReactNode;
  size?: number;
}) {
  const r = (size - 7) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--muted)" strokeWidth={5} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={5}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="absolute inset-0 flex items-center justify-center">{children}</span>
      </div>
      <span
        className={cn(
          "tabular absolute -bottom-0.5 left-1/2 -translate-x-1/2 rounded-full bg-card px-1 text-[10px] font-bold",
        )}
        style={{ color }}
      >
        {pct}%
      </span>
    </div>
  );
}
