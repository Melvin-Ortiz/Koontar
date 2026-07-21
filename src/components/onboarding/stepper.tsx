"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type Milestone = 1 | 2 | 3;

interface MilestoneStepperProps {
  milestoneActual: Milestone;
}

const MILESTONES = [
  { id: 1 as Milestone, label: "Crear espacio" },
  { id: 2 as Milestone, label: "Tu dinero" },
  { id: 3 as Milestone, label: "Listo" },
];

/**
 * Stepper de progreso por hitos (Milestones), no numérico.
 * Ref: implementation_plan_onboarding_v2.md (Sección 10)
 */
export function MilestoneStepper({ milestoneActual }: MilestoneStepperProps) {
  return (
    <div className="w-full max-w-sm mx-auto px-4 py-2">
      <div className="flex items-center justify-between relative">
        {/* Línea conectora de fondo */}
        <div className="absolute top-1/2 left-4 right-4 h-0.5 -translate-y-1/2 bg-border/60 -z-0" />

        {MILESTONES.map((m) => {
          const esActivo = milestoneActual === m.id;
          const esCompletado = milestoneActual > m.id;

          return (
            <div key={m.id} className="relative z-10 flex flex-col items-center gap-1.5">
              <div
                className={cn(
                  "flex size-7 items-center justify-center rounded-full text-xs font-bold transition-all duration-300",
                  esCompletado && "bg-[#1B7E85] text-white shadow-sm scale-95",
                  esActivo && "bg-[#2EC486] text-white ring-4 ring-[#2EC486]/20 scale-105",
                  !esActivo && !esCompletado && "bg-card border-2 border-border text-muted-foreground/50 opacity-60"
                )}
              >
                {esCompletado ? (
                  <Check className="size-3.5 stroke-[3]" />
                ) : (
                  <span className="size-2 rounded-full bg-current" />
                )}
              </div>
              <span
                className={cn(
                  "text-[11px] font-medium transition-colors whitespace-nowrap",
                  esActivo && "font-bold text-foreground",
                  esCompletado && "text-[#1B7E85]",
                  !esActivo && !esCompletado && "text-muted-foreground/60"
                )}
              >
                {m.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
