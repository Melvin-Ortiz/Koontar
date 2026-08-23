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
  // La visibilidad es estado DERIVADO: se muestra mientras la prop lo pida y el
  // temporizador no haya vencido. Antes se copiaba la prop a estado desde un
  // efecto, lo que provocaba un render de más en cada celebración.
  const [expirado, setExpirado] = useState(false);
  const [showAnterior, setShowAnterior] = useState(showCelebration);

  // Reinicio del contador cuando la prop cambia. Ajustar estado DURANTE el
  // render es el patrón que React documenta para esto: se resuelve antes de
  // pintar, sin el parpadeo que deja hacerlo en un efecto.
  if (showAnterior !== showCelebration) {
    setShowAnterior(showCelebration);
    setExpirado(false);
  }

  const visible = showCelebration && !expirado;

  useEffect(() => {
    if (!visible) return;
    // El `setState` vive dentro del callback del temporizador, no en el cuerpo
    // del efecto: es sincronizar con un sistema externo, que es justo para lo
    // que sirven los efectos.
    const timer = setTimeout(() => {
      setExpirado(true);
      onFinished?.();
    }, 3000);
    return () => clearTimeout(timer);
  }, [visible, onFinished]);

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
