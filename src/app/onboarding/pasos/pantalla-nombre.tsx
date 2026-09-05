"use client";

import { useState } from "react";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import { Stepper } from "@/components/onboarding/stepper";
import { Haptics } from "@/lib/ui/haptics";
import { SoundEngine } from "@/lib/ui/sound-effects";

interface PantallaNombreProps {
  initialValue: string;
  onSiguiente: (nombre: string) => void;
  onAtras: () => void;
  isSaving?: boolean;
}

const SUGERENCIAS = [
  { label: "Mis finanzas personales", icon: "🏠" },
  { label: "Mi Negocio / Freelance", icon: "💼" },
  { label: "Hogar y Familia", icon: "👨‍👩‍👧" },
  { label: "Bóveda Patrimonial", icon: "💎" },
];

export function PantallaNombre({ initialValue, onSiguiente, onAtras, isSaving }: PantallaNombreProps) {
  const [nombre, setNombre] = useState(initialValue || "Mis finanzas personales");
  const [error, setError] = useState("");
  const [mostrarCheck, setMostrarCheck] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = nombre.trim();
    if (val.length < 3 || val.length > 60) {
      setError("El nombre debe tener entre 3 y 60 caracteres.");
      return;
    }
    setError("");
    setMostrarCheck(true);
    Haptics.stepSuccess();
    SoundEngine.playStepSuccess();
    setTimeout(() => {
      onSiguiente(val);
    }, 120);
  };

  const handleSelectSugerencia = (sug: string) => {
    setNombre(sug);
    setError("");
    Haptics.selection();
    SoundEngine.playClick();
  };

  return (
    <div className="space-y-6">
      <Stepper currentMilestone="espacio" />

      <div className="space-y-2 text-center">
        <h2 className="text-xl sm:text-2xl font-black text-foreground tracking-tight">
          ¿Cómo quieres llamar a tu espacio financiero?
        </h2>
        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
          Este será el nombre de tu bóveda donde administrarás tu patrimonio. Puedes cambiarlo cuando quieras.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="relative">
          <input
            type="text"
            value={nombre}
            onChange={(e) => {
              setNombre(e.target.value);
              if (error) setError("");
            }}
            placeholder="Mis finanzas personales"
            autoFocus
            className={`w-full rounded-2xl border bg-card/70 backdrop-blur-md px-4 py-3.5 text-sm font-semibold text-foreground placeholder:text-muted-foreground/40 focus:outline-none transition-all ${
              error
                ? "border-destructive ring-2 ring-destructive/30"
                : "border-[#1B7E85]/40 focus:border-[#2EC486] focus:ring-4 focus:ring-[#2EC486]/15"
            }`}
          />
          {mostrarCheck && (
            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 flex size-6 items-center justify-center rounded-full bg-[#2EC486] text-[#0D1B2A] animate-in zoom-in-50">
              <Check className="size-4 stroke-[3]" />
            </span>
          )}
        </div>

        {/* Chips de sugerencias rápidas de 1 toque */}
        <div className="space-y-1.5 pt-0.5">
          <div className="text-[11px] font-bold text-muted-foreground/70 flex items-center gap-1">
            <Sparkles className="size-3 text-[#2EC486]" />
            <span>Sugerencias rápidas:</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SUGERENCIAS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => handleSelectSugerencia(s.label)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium border transition-all cursor-pointer ${
                  nombre === s.label
                    ? "bg-[#2EC486]/15 text-[#2EC486] border-[#2EC486]/40 font-bold"
                    : "bg-card/40 text-foreground/70 hover:text-foreground border-border/50 hover:bg-card/80"
                }`}
              >
                <span>{s.icon}</span> <span className="ml-1">{s.label}</span>
              </button>
            ))}
          </div>
        </div>

        {error && <p className="text-xs font-semibold text-destructive">{error}</p>}

        <div className="flex items-center gap-3 pt-3">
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
