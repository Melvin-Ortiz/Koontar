"use client";

import { useState } from "react";
import { ArrowRight, Calendar, Check } from "lucide-react";
import { Stepper } from "@/components/onboarding/stepper";

interface PantallaFrecuenciaProps {
  initialValue: string;
  onSiguiente: (frecuencia: string) => void;
  onAtras: () => void;
  isSaving?: boolean;
}

const OPCIONES_FRECUENCIA = [
  { value: "weekly", label: "Semanal", desc: "Recibes ingresos cada semana" },
  { value: "biweekly", label: "Quincenal", desc: "Recibes ingresos los días 15 y 30 de cada mes" },
  { value: "monthly", label: "Mensual", desc: "Recibes ingresos una vez al mes" },
  { value: "variable", label: "Variable o por proyecto", desc: "Ingresos irregulares o por servicios independientes" },
  { value: "other", label: "Otro", desc: "Cualquier otra frecuencia" },
];

/**
 * Pantalla 4 — Frecuencia de ingresos.
 * Ref: implementation_plan_onboarding_v2.md (Sección 2 — Pantalla 4)
 */
export function PantallaFrecuencia({
  initialValue,
  onSiguiente,
  onAtras,
  isSaving,
}: PantallaFrecuenciaProps) {
  const [frecuencia, setFrecuencia] = useState(initialValue || "biweekly");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSiguiente(frecuencia);
  };

  return (
    <div className="space-y-5">
      <Stepper currentMilestone="espacio" />

      <div className="space-y-1.5 text-center">
        <h2 className="text-xl font-extrabold text-foreground tracking-tight">
          ¿Con qué frecuencia recibes tus ingresos principales?
        </h2>
        <p className="text-xs text-muted-foreground">
          Esto nos ayudará a organizar tu calendario financiero en el ciclo que más te sirve.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          {OPCIONES_FRECUENCIA.map((op) => {
            const isSelected = frecuencia === op.value;
            return (
              <button
                key={op.value}
                type="button"
                onClick={() => setFrecuencia(op.value)}
                className={`w-full flex items-center justify-between rounded-xl p-3 text-left transition-all border ${
                  isSelected
                    ? "bg-[#1B7E85]/15 border-[#2EC486] text-foreground ring-1 ring-[#2EC486]/30"
                    : "bg-card border-border/60 hover:border-border text-foreground/90"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${
                      isSelected ? "bg-[#2EC486] text-[#0D1B2A]" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    <Calendar className="size-4" />
                  </span>
                  <div>
                    <h3 className="text-xs font-bold">{op.label}</h3>
                    <p className="text-[10px] text-muted-foreground">{op.desc}</p>
                  </div>
                </div>
                {isSelected && <Check className="size-4 text-[#2EC486] shrink-0 stroke-[3]" />}
              </button>
            );
          })}
        </div>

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
