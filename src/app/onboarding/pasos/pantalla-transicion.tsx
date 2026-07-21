"use client";

import { useEffect, useState } from "react";
import { Check, Sparkles } from "lucide-react";
import { MilestoneStepper } from "@/components/onboarding/stepper";

interface PantallaTransicionProps {
  onFinalizar: () => void;
}

export function PantallaTransicion({ onFinalizar }: PantallaTransicionProps) {
  const [pasos, setPasos] = useState([false, false, false, false]);

  useEffect(() => {
    const t1 = setTimeout(() => setPasos([true, false, false, false]), 180);
    const t2 = setTimeout(() => setPasos([true, true, false, false]), 360);
    const t3 = setTimeout(() => setPasos([true, true, true, false]), 540);
    const t4 = setTimeout(() => setPasos([true, true, true, true]), 720);
    const tEnd = setTimeout(() => onFinalizar(), 1200);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      clearTimeout(tEnd);
    };
  }, [onFinalizar]);

  return (
    <div
      onClick={onFinalizar}
      className="flex flex-1 flex-col justify-between px-6 py-6 max-w-md mx-auto w-full cursor-pointer"
    >
      <MilestoneStepper milestoneActual={3} />

      <div className="flex-1 flex flex-col justify-center space-y-6 my-auto text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-[#2EC486]/20 text-[#2EC486] animate-bounce">
          <Sparkles className="size-7" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold text-[#E6EDF3] tracking-tight">
            Tu espacio financiero está listo.
          </h1>
          <p className="text-xs text-[#E6EDF3]/70">
            Hemos preparado tu panel inicial con datos reales.
          </p>
        </div>

        {/* Lista de checkmarks animada */}
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 max-w-xs mx-auto w-full space-y-2.5 text-left text-xs font-semibold">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex size-5 items-center justify-center rounded-full transition-all duration-300 ${
                pasos[0] ? "bg-[#2EC486] text-white scale-100" : "bg-white/10 text-transparent scale-75"
              }`}
            >
              <Check className="size-3 stroke-[3]" />
            </span>
            <span className={pasos[0] ? "text-white" : "text-white/30"}>Espacio creado</span>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`flex size-5 items-center justify-center rounded-full transition-all duration-300 ${
                pasos[1] ? "bg-[#2EC486] text-white scale-100" : "bg-white/10 text-transparent scale-75"
              }`}
            >
              <Check className="size-3 stroke-[3]" />
            </span>
            <span className={pasos[1] ? "text-white" : "text-white/30"}>Región configurada</span>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`flex size-5 items-center justify-center rounded-full transition-all duration-300 ${
                pasos[2] ? "bg-[#2EC486] text-white scale-100" : "bg-white/10 text-transparent scale-75"
              }`}
            >
              <Check className="size-3 stroke-[3]" />
            </span>
            <span className={pasos[2] ? "text-white" : "text-white/30"}>Categorías listas</span>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`flex size-5 items-center justify-center rounded-full transition-all duration-300 ${
                pasos[3] ? "bg-[#2EC486] text-white scale-100" : "bg-white/10 text-transparent scale-75"
              }`}
            >
              <Check className="size-3 stroke-[3]" />
            </span>
            <span className={pasos[3] ? "text-white" : "text-white/30"}>Primera cuenta registrada</span>
          </div>
        </div>
      </div>

      <p className="text-center text-[11px] text-[#E6EDF3]/40">
        Entrando a tu Dashboard… (Toca para omitir)
      </p>
    </div>
  );
}
