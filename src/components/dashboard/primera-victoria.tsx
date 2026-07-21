"use client";

import { useState, useEffect } from "react";
import { CelebracionCheck } from "@/components/onboarding/celebracion-check";

interface PrimeraVictoriaProps {
  showCelebration: boolean;
  onFinished?: () => void;
}

/**
 * Componente de Celebración de la Primera Victoria.
 * Aparece 3 segundos cuando se completa la primera acción financiera.
 * Ref: implementation_plan_onboarding_v2.md (Sección 6.4)
 */
export function PrimeraVictoria({ showCelebration, onFinished }: PrimeraVictoriaProps) {
  const [visible, setVisible] = useState(showCelebration);

  useEffect(() => {
    if (showCelebration) {
      setVisible(true);
      const timer = setTimeout(() => {
        setVisible(false);
        if (onFinished) onFinished();
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [showCelebration, onFinished]);

  if (!visible) return null;

  return (
    <div className="rounded-2xl border border-[#2EC486]/40 bg-[#12355B]/95 p-6 text-white shadow-xl animate-in fade-in zoom-in-95 duration-300">
      <CelebracionCheck
        message="¡Excelente! Primera acción completada."
        submessage="Acabas de completar tu primera acción financiera en Koontar. Desde este momento generaremos análisis personalizados."
      />
    </div>
  );
}
