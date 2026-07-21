"use client";

import { Check } from "lucide-react";

interface CelebracionCheckProps {
  message?: string;
  submessage?: string;
}

/**
 * Componente de animación de checkmark elegante para la transición y la primera victoria.
 * Animación de expansión (scale 0 -> 1.2 -> 1 en 350ms, easing ease-out).
 * Respeta prefers-reduced-motion.
 * Ref: implementation_plan_onboarding_v2.md (Sección 6.4 y QA §14)
 */
export function CelebracionCheck({
  message = "¡Excelente! Primera acción completada.",
  submessage = "Desde este momento generaremos análisis personalizados en tu espacio.",
}: CelebracionCheckProps) {
  return (
    <div className="flex flex-col items-center justify-center space-y-4 py-8 text-center animate-in fade-in duration-300">
      <div className="relative flex size-20 items-center justify-center rounded-full bg-gradient-to-tr from-[#1B7E85] to-[#2EC486] text-white shadow-xl shadow-[#2EC486]/30 transition-transform motion-safe:animate-[ping_350ms_ease-out_1,scale-up_350ms_ease-out_1]">
        <Check className="size-10 stroke-[3]" />
      </div>

      <div className="space-y-1.5 max-w-xs">
        <h2 className="text-xl font-extrabold text-foreground tracking-tight">{message}</h2>
        {submessage && <p className="text-xs text-muted-foreground leading-relaxed">{submessage}</p>}
      </div>
    </div>
  );
}
