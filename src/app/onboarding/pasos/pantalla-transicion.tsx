"use client";

import { useEffect } from "react";
import { Check } from "lucide-react";
import { Stepper } from "@/components/onboarding/stepper";

interface PantallaTransicionProps {
  onFinalizar: () => void;
}

/**
 * Pantalla 7 — Transición "Tu espacio está listo"
 * Ref: implementation_plan_onboarding_v2.md (Sección 3 — Pantalla 7)
 * Duración: 800ms exactos. Redirige automáticamente.
 */
export function PantallaTransicion({ onFinalizar }: PantallaTransicionProps) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onFinalizar();
    }, 800);

    return () => clearTimeout(timer);
  }, [onFinalizar]);

  return (
    <div
      onClick={onFinalizar}
      className="flex flex-col items-center justify-center min-h-[400px] text-center space-y-6 cursor-pointer select-none"
    >
      <Stepper currentMilestone="listo" />

      <div className="space-y-3 py-4">
        <div className="space-y-2 text-left max-w-xs mx-auto text-xs text-foreground/90 font-medium">
          <div className="flex items-center gap-2 animate-in fade-in slide-in-from-bottom-1 duration-200">
            <span className="flex size-5 items-center justify-center rounded-full bg-[#2EC486] text-[#0D1B2A]">
              <Check className="size-3 stroke-[3]" />
            </span>
            <span>Espacio creado</span>
          </div>

          <div className="flex items-center gap-2 animate-in fade-in slide-in-from-bottom-1 duration-200 delay-150">
            <span className="flex size-5 items-center justify-center rounded-full bg-[#2EC486] text-[#0D1B2A]">
              <Check className="size-3 stroke-[3]" />
            </span>
            <span>Región configurada</span>
          </div>

          <div className="flex items-center gap-2 animate-in fade-in slide-in-from-bottom-1 duration-200 delay-300">
            <span className="flex size-5 items-center justify-center rounded-full bg-[#2EC486] text-[#0D1B2A]">
              <Check className="size-3 stroke-[3]" />
            </span>
            <span>Categorías listas</span>
          </div>

          <div className="flex items-center gap-2 animate-in fade-in slide-in-from-bottom-1 duration-200 delay-450">
            <span className="flex size-5 items-center justify-center rounded-full bg-[#2EC486] text-[#0D1B2A]">
              <Check className="size-3 stroke-[3]" />
            </span>
            <span>Primera cuenta registrada</span>
          </div>
        </div>

        <h2 className="text-xl font-extrabold text-[#2EC486] pt-2 animate-in fade-in duration-300">
          Tu espacio financiero está listo.
        </h2>
      </div>
    </div>
  );
}
