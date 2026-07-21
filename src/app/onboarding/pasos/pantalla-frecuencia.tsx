"use client";

import { useState } from "react";
import { Calendar, Check, Sparkles } from "lucide-react";
import { MilestoneStepper } from "@/components/onboarding/stepper";

export interface FrecuenciaItem {
  id: "weekly" | "biweekly" | "monthly" | "variable" | "other";
  label: string;
  desc: string;
  popular?: boolean;
}

const FRECUENCIAS: FrecuenciaItem[] = [
  {
    id: "biweekly",
    label: "Quincenal",
    desc: "Cobro los días 15 y 30 de cada mes (muy común en RD)",
    popular: true,
  },
  {
    id: "monthly",
    label: "Mensual",
    desc: "Cobro un único pago al final o inicio del mes",
  },
  {
    id: "weekly",
    label: "Semanal",
    desc: "Cobro cada viernes o inicio de semana",
  },
  {
    id: "variable",
    label: "Variable o por proyecto",
    desc: "Trabajo independiente, honorarios o comisión",
  },
  {
    id: "other",
    label: "Otro",
    desc: "Combinación especial o múltiples ingresos",
  },
];

interface PantallaFrecuenciaProps {
  frecuenciaInicial: string;
  onContinuar: (id: string) => void;
  isSaving: boolean;
}

export function PantallaFrecuencia({
  frecuenciaInicial,
  onContinuar,
  isSaving,
}: PantallaFrecuenciaProps) {
  const [seleccionada, setSeleccionada] = useState<string>(
    frecuenciaInicial || "biweekly"
  );

  return (
    <div className="flex flex-1 flex-col justify-between px-6 py-6 max-w-md mx-auto w-full">
      <MilestoneStepper milestoneActual={1} />

      <div className="flex-1 flex flex-col justify-center space-y-5 my-auto pt-2">
        <div className="space-y-1.5">
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#E6EDF3] tracking-tight">
            ¿Con qué frecuencia recibes tus ingresos principales?
          </h1>
          <p className="text-xs text-[#E6EDF3]/70 leading-relaxed">
            Esto nos ayudará a organizar tu calendario financiero y mostrarte la información en el ciclo que más te sirve.
          </p>
        </div>

        <div className="space-y-2.5">
          {FRECUENCIAS.map((f) => {
            const es = seleccionada === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSeleccionada(f.id)}
                className={`w-full flex items-start justify-between p-3.5 rounded-xl border text-left transition-all ${
                  es
                    ? "bg-[#1B7E85]/25 border-[#2EC486] text-white shadow-md shadow-[#2EC486]/10"
                    : "bg-white/5 border-white/10 text-[#E6EDF3]/80 hover:bg-white/10"
                }`}
              >
                <div className="flex items-start gap-3 min-w-0 pr-2">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[#2EC486] mt-0.5">
                    <Calendar className="size-4" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-white">{f.label}</p>
                      {f.popular && (
                        <span className="rounded-full bg-[#2EC486]/20 px-2 py-0.5 text-[9.5px] font-extrabold text-[#2EC486] uppercase tracking-wider">
                          Recomendado RD
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-white/50 leading-normal mt-0.5">{f.desc}</p>
                  </div>
                </div>

                {es && (
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#2EC486] text-white mt-1">
                    <Check className="size-3 stroke-[3]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onContinuar(seleccionada)}
          disabled={isSaving}
          className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-[#1B7E85] to-[#2EC486] text-white font-extrabold text-base shadow-lg shadow-[#2EC486]/20 active:scale-[0.98] disabled:opacity-50 transition-all flex items-center justify-center gap-2"
        >
          {isSaving ? (
            <>
              <Sparkles className="size-4 animate-spin" />
              Guardando frecuencia…
            </>
          ) : (
            "Continuar"
          )}
        </button>
      </div>

      <p className="text-center text-[11px] text-[#E6EDF3]/40">
        Paso 3 de 3 en Crear espacio
      </p>
    </div>
  );
}
