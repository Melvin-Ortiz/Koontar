"use client";

import { useState } from "react";
import { CalendarDays, ChevronDown, Plus, Rocket, Target, Landmark, BarChart3, EllipsisVertical } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon";
import { Money } from "@/components/ui/money";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { formatFecha } from "@/lib/format";
import { objetivos, resumenMetas, type Objetivo } from "@/lib/demo-data";

/**
 * Metas — calibrada contra el prototipo: tabs Activas/Completadas, resumen
 * (activas · ahorrado total · progreso promedio), tarjetas de meta con tile,
 * barra de color propio, % y "Faltan", y banner de refuerzo.
 */
export default function MetasPage() {
  const [tab, setTab] = useState<"activas" | "completadas">("activas");
  const visibles = objetivos.filter((o) => (tab === "activas" ? !o.completada : o.completada));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Metas</h1>
        <button
          type="button"
          aria-label="Nueva meta"
          className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-colors hover:bg-primary-hover"
        >
          <Plus className="size-5" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border">
        {(["activas", "completadas"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              "-mb-px flex-1 border-b-2 px-4 pb-2.5 pt-1 text-sm font-semibold capitalize transition-colors",
              tab === t
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Resumen */}
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <p className="flex items-center gap-2 text-sm font-bold">
            <CalendarDays className="size-4 text-muted-foreground" />
            Resumen de metas
          </p>
          <button
            type="button"
            className="flex items-center gap-1 text-[13px] font-semibold text-muted-foreground hover:text-foreground"
          >
            Este año <ChevronDown className="size-4" />
          </button>
        </div>
        <div className="grid grid-cols-3 divide-x divide-border">
          <Stat icono={<Target className="size-4" />} bg="bg-primary-subtle text-primary" valor={String(resumenMetas.activas)} etiqueta="Metas activas" />
          <Stat icono={<Landmark className="size-4" />} bg="bg-positive-subtle text-positive" valor={<Money monto={resumenMetas.ahorradoTotal} decimales={false} className="text-[15px] font-extrabold" />} etiqueta="Ahorrado en total" />
          <Stat icono={<BarChart3 className="size-4" />} bg="bg-[color-mix(in_oklch,var(--chart-4)_16%,transparent)] text-[var(--chart-4)]" valor={`${resumenMetas.progresoPromedio}%`} etiqueta="Progreso promedio" />
        </div>
      </Card>

      {/* Lista */}
      <section>
        <h2 className="mb-2 text-[15px] font-bold">
          {tab === "activas" ? "Mis metas activas" : "Metas completadas"}
        </h2>
        <div className="space-y-3">
          {visibles.map((m) => (
            <MetaCard key={m.id} meta={m} />
          ))}
          {visibles.length === 0 && (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              Todavía no hay metas completadas. ¡La primera está cerca!
            </Card>
          )}
        </div>
      </section>

      {/* Banner */}
      <Card className="flex items-center gap-3.5 border-positive/25 bg-positive-subtle p-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-positive text-positive-foreground">
          <Rocket className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-positive">¡Vas excelente!</p>
          <p className="text-[13px] leading-snug text-foreground/80">
            Llevas <Money monto={resumenMetas.ahorradoTotal} decimales={false} className="text-[13px] text-positive" /> ahorrados
            este año. Sigue así para alcanzar todas tus metas.
          </p>
        </div>
      </Card>
    </div>
  );
}

function Stat({
  icono,
  bg,
  valor,
  etiqueta,
}: {
  icono: React.ReactNode;
  bg: string;
  valor: React.ReactNode;
  etiqueta: string;
}) {
  return (
    <div className="flex flex-col items-center gap-1 px-1 text-center">
      <span className={cn("flex size-8 items-center justify-center rounded-full", bg)}>{icono}</span>
      <p className="tabular text-[15px] font-extrabold">{valor}</p>
      <p className="text-[11px] font-medium leading-tight text-muted-foreground">{etiqueta}</p>
    </div>
  );
}

function MetaCard({ meta }: { meta: Objetivo }) {
  const pct = Math.min(100, Math.round((meta.acumulado / meta.objetivo) * 100));
  const faltan = Math.max(0, meta.objetivo - meta.acumulado);

  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <IconTile name={meta.icono} color={meta.color} className="size-12 rounded-xl" iconClassName="size-6" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{meta.nombre}</p>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <CalendarDays className="size-3.5" />
                {meta.fechaObjetivo ? formatFecha(meta.fechaObjetivo, true) : "Meta continua"}
              </p>
            </div>
            <div className="flex shrink-0 items-start gap-1">
              <div className="text-right">
                <Money monto={meta.acumulado} decimales={false} className="block text-sm" />
                <p className="text-[11px] text-muted-foreground">
                  de <Money monto={meta.objetivo} decimales={false} className="text-[11px] font-medium text-muted-foreground" />
                </p>
              </div>
              <button type="button" aria-label="Opciones" className="text-muted-foreground hover:text-foreground">
                <EllipsisVertical className="size-4" />
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-2">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full transition-[width] duration-500"
                style={{ width: `${pct}%`, background: `var(--${meta.color})` }}
              />
            </div>
            <span className="tabular shrink-0 text-xs font-bold">{pct}%</span>
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
            <span className="truncate font-semibold text-positive">
              <Money monto={meta.acumulado} decimales={false} className="text-xs text-positive" /> ahorrado
            </span>
            {meta.completada ? (
              <span className="font-bold text-positive">¡Completada! 🎉</span>
            ) : (
              <span className="shrink-0 text-muted-foreground">
                Faltan <Money monto={faltan} decimales={false} className="text-xs font-semibold text-foreground" />
              </span>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}
