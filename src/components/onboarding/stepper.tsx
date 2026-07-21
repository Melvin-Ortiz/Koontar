"use client";

import { Check } from "lucide-react";

interface StepperProps {
  currentMilestone: "espacio" | "dinero" | "listo";
}

/**
 * Indicador de progreso por hitos (milestones), no numérico.
 * Ref: implementation_plan_onboarding_v2.md (Sección 10)
 */
export function Stepper({ currentMilestone }: StepperProps) {
  const milestones = [
    { key: "espacio", label: "Crear espacio" },
    { key: "dinero", label: "Tu dinero" },
    { key: "listo", label: "Listo" },
  ] as const;

  const getStatus = (key: string) => {
    if (key === currentMilestone) return "active";
    if (
      (currentMilestone === "dinero" && key === "espacio") ||
      (currentMilestone === "listo" && (key === "espacio" || key === "dinero"))
    ) {
      return "completed";
    }
    return "pending";
  };

  return (
    <div className="w-full max-w-sm mx-auto px-4 py-3">
      <div className="flex items-center justify-between relative">
        {/* Línea conectora */}
        <div className="absolute top-1/2 left-0 right-0 h-0.5 -translate-y-1/2 bg-muted/30 -z-0" />

        {milestones.map((m) => {
          const status = getStatus(m.key);
          return (
            <div key={m.key} className="relative z-10 flex flex-col items-center gap-1 bg-[#0D1B2A] px-2">
              <div
                className={`flex size-6 items-center justify-center rounded-full text-[10px] font-bold transition-all duration-300 ${
                  status === "active"
                    ? "bg-[#2EC486] text-[#0D1B2A] ring-4 ring-[#2EC486]/20 scale-110"
                    : status === "completed"
                    ? "bg-[#1B7E85] text-white"
                    : "bg-muted/40 text-muted-foreground border border-muted/50"
                }`}
              >
                {status === "completed" ? <Check className="size-3.5 stroke-[3]" /> : null}
                {status === "active" ? <span className="size-2 rounded-full bg-[#0D1B2A]" /> : null}
                {status === "pending" ? <span className="size-1.5 rounded-full bg-muted-foreground/40" /> : null}
              </div>
              <span
                className={`text-[11px] font-medium transition-colors ${
                  status === "active"
                    ? "text-[#2EC486] font-bold"
                    : status === "completed"
                    ? "text-[#1B7E85]"
                    : "text-muted-foreground/60"
                }`}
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
