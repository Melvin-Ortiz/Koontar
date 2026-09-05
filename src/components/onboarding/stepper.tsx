"use client";

import { motion } from "framer-motion";
import { Check } from "lucide-react";

interface StepperProps {
  currentMilestone: "espacio" | "dinero" | "listo";
}

/**
 * Liquid Stepper v2.0
 * Indicador de progreso por hitos con física de resortes y cápsula fluida.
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
    <div className="w-full max-w-sm mx-auto px-4 py-2 select-none">
      <div className="flex items-center justify-between relative">
        {/* Barra de progreso de fondo */}
        <div className="absolute top-1/2 left-4 right-4 h-0.5 -translate-y-1/2 bg-white/10 -z-0" />

        {milestones.map((m) => {
          const status = getStatus(m.key);
          return (
            <div key={m.key} className="relative z-10 flex flex-col items-center gap-1.5 px-1">
              <div className="relative flex items-center justify-center">
                {/* Anillo de resplandor activo */}
                {status === "active" && (
                  <motion.div
                    layoutId="stepper-glow"
                    transition={{ type: "spring", stiffness: 350, damping: 28 }}
                    className="absolute -inset-1 rounded-full bg-[#2EC486]/30 blur-sm"
                  />
                )}

                <motion.div
                  animate={{
                    scale: status === "active" ? 1.15 : 1,
                  }}
                  transition={{ type: "spring", stiffness: 400, damping: 25 }}
                  className={`flex size-6 items-center justify-center rounded-full text-[10px] font-bold transition-colors ${
                    status === "active"
                      ? "bg-[#2EC486] text-[#0D1B2A] ring-2 ring-[#2EC486]/40 shadow-md shadow-[#2EC486]/30"
                      : status === "completed"
                      ? "bg-[#1B7E85] text-white"
                      : "bg-[#0D1B2A] text-white/40 border border-white/20"
                  }`}
                >
                  {status === "completed" ? (
                    <Check className="size-3.5 stroke-[3]" />
                  ) : status === "active" ? (
                    <span className="size-2 rounded-full bg-[#0D1B2A]" />
                  ) : (
                    <span className="size-1.5 rounded-full bg-white/30" />
                  )}
                </motion.div>
              </div>

              <span
                className={`text-[11px] tracking-tight transition-colors ${
                  status === "active"
                    ? "text-[#2EC486] font-extrabold"
                    : status === "completed"
                    ? "text-[#1B7E85] font-semibold"
                    : "text-white/40 font-medium"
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
