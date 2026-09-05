"use client";

import { useState } from "react";
import { ArrowRight, Calendar, Check } from "lucide-react";
import { motion } from "framer-motion";
import { Stepper } from "@/components/onboarding/stepper";
import { Haptics } from "@/lib/ui/haptics";
import { SoundEngine } from "@/lib/ui/sound-effects";

interface PantallaFrecuenciaProps {
  initialValue: string;
  onSiguiente: (frecuencia: string) => void;
  onAtras: () => void;
  isSaving?: boolean;
}

const OPCIONES_FRECUENCIA = [
  { value: "biweekly", label: "Quincenal", desc: "Días 15 y 30 de cada mes", tag: "Más común" },
  { value: "monthly", label: "Mensual", desc: "Un solo pago al final o inicio del mes", tag: "" },
  { value: "weekly", label: "Semanal", desc: "Pagos regulares cada semana", tag: "" },
  { value: "variable", label: "Variable / Freelance", desc: "Ingresos por proyecto o comisiones independientes", tag: "" },
  { value: "other", label: "Otra frecuencia", desc: "Ciclos personalizados o estacionales", tag: "" },
];

export function PantallaFrecuencia({
  initialValue,
  onSiguiente,
  onAtras,
  isSaving,
}: PantallaFrecuenciaProps) {
  const [frecuencia, setFrecuencia] = useState(initialValue || "biweekly");

  const handleSelect = (val: string) => {
    setFrecuencia(val);
    Haptics.selection();
    SoundEngine.playClick();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    Haptics.stepSuccess();
    SoundEngine.playStepSuccess();
    onSiguiente(frecuencia);
  };

  return (
    <div className="space-y-5">
      <Stepper currentMilestone="espacio" />

      <div className="space-y-1.5 text-center">
        <h2 className="text-xl sm:text-2xl font-black text-foreground tracking-tight">
          ¿Con qué frecuencia recibes tus ingresos principales?
        </h2>
        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
          Esto nos ayudará a sincronizar el calendario de presupuestos y proyecciones de flujo con tu ciclo real.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          {OPCIONES_FRECUENCIA.map((op) => {
            const isSelected = frecuencia === op.value;
            return (
              <motion.button
                key={op.value}
                type="button"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                onClick={() => handleSelect(op.value)}
                className={`w-full flex items-center justify-between rounded-2xl p-3 sm:p-3.5 text-left transition-all border cursor-pointer ${
                  isSelected
                    ? "bg-[#1B7E85]/20 border-[#2EC486] text-foreground ring-2 ring-[#2EC486]/30 shadow-md shadow-[#2EC486]/10"
                    : "bg-card/50 border-border/60 hover:border-border hover:bg-card/80 text-foreground/85"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      isSelected
                        ? "bg-[#2EC486] text-[#0D1B2A] shadow-sm"
                        : "bg-muted/70 text-muted-foreground"
                    }`}
                  >
                    <Calendar className="size-4" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-xs sm:text-sm font-extrabold">{op.label}</h3>
                      {op.tag && (
                        <span className="rounded-full bg-[#2EC486]/15 border border-[#2EC486]/30 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#2EC486]">
                          {op.tag}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground font-medium">{op.desc}</p>
                  </div>
                </div>

                {isSelected && (
                  <div className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#2EC486] text-[#0D1B2A]">
                    <Check className="size-3 stroke-[3]" />
                  </div>
                )}
              </motion.button>
            );
          })}
        </div>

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
