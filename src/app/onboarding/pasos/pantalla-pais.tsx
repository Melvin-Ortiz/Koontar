"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { motion } from "framer-motion";
import { Stepper } from "@/components/onboarding/stepper";
import { PaisSelector, PAISES_CATALOGO, type PaisOption } from "@/components/onboarding/pais-selector";
import { ResumenRegional } from "@/components/onboarding/resumen-regional";
import { Haptics } from "@/lib/ui/haptics";
import { SoundEngine } from "@/lib/ui/sound-effects";

interface PantallaPaisProps {
  initialCode: string;
  onSiguiente: (pais: PaisOption) => void;
  onAtras: () => void;
  isSaving?: boolean;
}

export function PantallaPais({ initialCode, onSiguiente, onAtras, isSaving }: PantallaPaisProps) {
  const defaultPais = PAISES_CATALOGO.find((p) => p.code === initialCode) || PAISES_CATALOGO[0];
  const [paisSeleccionado, setPaisSeleccionado] = useState<PaisOption>(defaultPais);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    Haptics.stepSuccess();
    SoundEngine.playStepSuccess();
    onSiguiente(paisSeleccionado);
  };

  return (
    <div className="space-y-5">
      <Stepper currentMilestone="espacio" />

      <div className="space-y-1.5 text-center">
        <h2 className="text-xl sm:text-2xl font-black text-foreground tracking-tight">
          ¿En qué país administras normalmente tu dinero?
        </h2>
        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
          Configuraremos automáticamente la moneda, el catálogo de bancos y los formatos numéricos de tu región.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <PaisSelector value={paisSeleccionado.code} onChange={setPaisSeleccionado} />

        <ResumenRegional pais={paisSeleccionado} />

        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              Haptics.selection();
              SoundEngine.playClick();
              onAtras();
            }}
            className="rounded-xl border border-border/70 px-4 py-3 text-xs font-semibold text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-colors cursor-pointer"
          >
            Atrás
          </button>
          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={isSaving}
            className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1B7E85] to-[#2EC486] py-3.5 px-4 text-xs font-black text-white shadow-md shadow-[#2EC486]/20 transition-all disabled:opacity-50 cursor-pointer"
          >
            <span>{isSaving ? "Guardando..." : "Continuar"}</span>
            <ArrowRight className="size-4" />
          </motion.button>
        </div>
      </form>
    </div>
  );
}
