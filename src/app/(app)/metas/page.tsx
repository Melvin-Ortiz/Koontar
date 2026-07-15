"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, SlidersHorizontal } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useDensity } from "@/components/providers/density-provider";
import { objetivos, resumenMetas, type Objetivo } from "@/lib/demo-data";
import { MetaCard } from "@/components/metas/meta-card";
import { MetaResumenCard } from "@/components/metas/meta-resumen-card";
import { MetaBanner } from "@/components/metas/meta-banner";

/**
 * Metas — Lista principal refactorizada
 * Usa componentes modulares y el modo Normal/Avanzado.
 */
export default function MetasPage() {
  const { modo } = useDensity();
  const esAvanzado = modo === "avanzado";
  const [tab, setTab] = useState<"activas" | "completadas">("activas");
  const [orden, setOrden] = useState<"proximas" | "progreso" | "monto" | "prioridad">("proximas");

  // Filtrar activas/completadas
  let visibles = objetivos.filter((o) => (tab === "activas" ? !o.completada : o.completada));

  // Ordenar (solo relevante en modo avanzado, en normal es fijo "proximas")
  if (esAvanzado && visibles.length > 0) {
    visibles = [...visibles].sort((a, b) => {
      if (orden === "progreso") {
        const pctA = a.acumulado / a.objetivo;
        const pctB = b.acumulado / b.objetivo;
        return pctB - pctA; // Mayor progreso primero
      }
      if (orden === "monto") {
        return b.objetivo - a.objetivo; // Mayor monto primero
      }
      if (orden === "prioridad") {
        const peso = { alta: 3, media: 2, baja: 1 };
        const pA = a.prioridad ? peso[a.prioridad] : 0;
        const pB = b.prioridad ? peso[b.prioridad] : 0;
        return pB - pA;
      }
      // Por defecto: próximas (menor fecha primero)
      if (!a.fechaObjetivo) return 1;
      if (!b.fechaObjetivo) return -1;
      return new Date(a.fechaObjetivo).getTime() - new Date(b.fechaObjetivo).getTime();
    });
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Metas</h1>
        <Link
          href="/metas/crear"
          aria-label="Nueva meta"
          className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Plus className="size-5" />
        </Link>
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
      <MetaResumenCard
        activas={resumenMetas.activas}
        ahorradoTotal={resumenMetas.ahorradoTotal}
        progresoPromedio={resumenMetas.progresoPromedio}
        esAvanzado={esAvanzado}
      />

      {/* Lista */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[15px] font-bold">
            {tab === "activas" ? "Mis metas activas" : "Metas completadas"}
          </h2>
          {esAvanzado && (
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <SlidersHorizontal className="size-4" />
              <select
                value={orden}
                onChange={(e) => setOrden(e.target.value as any)}
                className="appearance-none bg-transparent text-[13px] font-semibold hover:text-foreground focus:outline-none"
              >
                <option value="proximas">Más próximas</option>
                <option value="progreso">Mayor progreso</option>
                <option value="monto">Mayor monto</option>
                <option value="prioridad">Prioridad</option>
              </select>
            </div>
          )}
        </div>
        
        <div className="space-y-3">
          {visibles.map((m) => (
            <MetaCard key={m.id} meta={m} esAvanzado={esAvanzado} />
          ))}
          {visibles.length === 0 && (
            <Card className="p-8 text-center text-sm font-medium text-muted-foreground">
              {tab === "activas" 
                ? "No tienes metas activas en este momento. ¡Crea una nueva!"
                : "Todavía no hay metas completadas. ¡La primera está cerca!"}
            </Card>
          )}
        </div>
      </section>

      {/* Banner */}
      <MetaBanner
        ahorradoTotal={resumenMetas.ahorradoTotal}
        progresoPromedio={resumenMetas.progresoPromedio}
        esAvanzado={esAvanzado}
      />
    </div>
  );
}
