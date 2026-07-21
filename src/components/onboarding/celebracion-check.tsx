"use client";

import { Check } from "lucide-react";

interface CelebracionCheckProps {
  message?: string;
  submessage?: string;
}

/**
 * Componente de animación de checkmark elegante para la transición y la primera victoria.
 * Ref: implementation_plan_onboarding_v2.md (Sección 6.4 y QA §14)
 */
export function CelebracionCheck({
  message = "Tu espacio financiero está listo.",
  submessage,
}: CelebracionCheckProps) {
  return (
    <div className="flex flex-col items-center justify-center space-y-4 py-8 text-center animate-in fade-in-50 zoom-in-95 duration-500">
      <div className="relative flex size-20 items-center justify-center rounded-full bg-gradient-to-tr from-[#1B7E85] to-[#2EC486] text-white shadow-xl shadow-[#2EC486]/20 motion-safe:animate-bounce-short">
        <Check className="size-10 stroke-[3]" />
      </div>

      <div className="space-y-1.5 max-w-xs">
        <h2 className="text-xl font-extrabold text-foreground tracking-tight">{message}</h2>
        {submessage && <p className="text-xs text-muted-foreground leading-relaxed">{submessage}</p>}
      </div>
    </div>
  );
}
