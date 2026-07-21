"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Stepper } from "@/components/onboarding/stepper";
import { PaisSelector, PAISES_CATALOGO, type PaisOption } from "@/components/onboarding/pais-selector";
import { ResumenRegional } from "@/components/onboarding/resumen-regional";

interface PantallaPaisProps {
  initialCode: string;
  onSiguiente: (pais: PaisOption) => void;
  onAtras: () => void;
  isSaving?: boolean;
}

/**
 * Pantalla 3 — País y configuración regional.
 * Ref: implementation_plan_onboarding_v2.md (Sección 2 — Pantalla 3)
 */
export function PantallaPais({ initialCode, onSiguiente, onAtras, isSaving }: PantallaPaisProps) {
  const defaultPais = PAISES_CATALOGO.find((p) => p.code === initialCode) || PAISES_CATALOGO[0];
  const [paisSeleccionado, setPaisSeleccionado] = useState<PaisOption>(defaultPais);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSiguiente(paisSeleccionado);
  };

  return (
    <div className="space-y-5">
      <Stepper currentMilestone="espacio" />

      <div className="space-y-1.5 text-center">
        <h2 className="text-xl font-extrabold text-foreground tracking-tight">
          ¿En qué país administras normalmente tu dinero?
        </h2>
        <p className="text-xs text-muted-foreground">
          Configuraremos automáticamente la moneda, los formatos y los bancos de tu región.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <PaisSelector value={paisSeleccionado.code} onChange={setPaisSeleccionado} />

        <ResumenRegional pais={paisSeleccionado} />

        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={onAtras}
            className="rounded-xl border border-border px-4 py-3 text-xs font-semibold text-muted-foreground hover:bg-muted"
          >
            Atrás
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1B7E85] to-[#2EC486] py-3 px-4 text-xs font-extrabold text-white shadow-md active:scale-95 transition-all disabled:opacity-50"
          >
            <span>{isSaving ? "Guardando..." : "Continuar"}</span>
            <ArrowRight className="size-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
