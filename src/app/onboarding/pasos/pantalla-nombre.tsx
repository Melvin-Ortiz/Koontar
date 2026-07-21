"use client";

import { useState } from "react";
import { Check, Sparkles } from "lucide-react";
import { MilestoneStepper } from "@/components/onboarding/stepper";

interface PantallaNombreProps {
  nombreInicial: string;
  onContinuar: (nombre: string) => void;
  isSaving: boolean;
}

export function PantallaNombre({
  nombreInicial,
  onContinuar,
  isSaving,
}: PantallaNombreProps) {
  const [nombre, setNombre] = useState(nombreInicial || "Mis finanzas personales");
  const [errorInline, setErrorInline] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trim = nombre.trim();
    if (trim.length < 3 || trim.length > 60) {
      setErrorInline("El nombre debe tener entre 3 y 60 caracteres.");
      return;
    }
    setErrorInline(null);
    onContinuar(trim);
  };

  const esValido = nombre.trim().length >= 3 && nombre.trim().length <= 60;

  return (
    <div className="flex flex-1 flex-col justify-between px-6 py-6 max-w-md mx-auto w-full">
      {/* Milestone Stepper */}
      <MilestoneStepper milestoneActual={1} />

      <div className="flex-1 flex flex-col justify-center space-y-6 my-auto pt-4">
        <div className="space-y-2">
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#E6EDF3] tracking-tight">
            ¿Cómo quieres llamar a tu espacio financiero?
          </h1>
          <p className="text-xs sm:text-sm text-[#E6EDF3]/70 leading-relaxed">
            Este será el lugar donde administrarás tu dinero.<br />
            Puedes cambiarlo cuando quieras.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative">
            <input
              type="text"
              value={nombre}
              onChange={(e) => {
                setNombre(e.target.value);
                if (errorInline) setErrorInline(null);
              }}
              placeholder="Mis finanzas personales"
              maxLength={60}
              className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3.5 text-base font-semibold text-white placeholder:text-white/30 focus:border-[#1B7E85] focus:bg-white/10 focus:outline-none transition-all pr-10"
              autoFocus
            />
            {esValido && (
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 flex size-5 items-center justify-center rounded-full bg-[#2EC486] text-white animate-in zoom-in-50 duration-150">
                <Check className="size-3 stroke-[3]" />
              </span>
            )}
          </div>

          {errorInline && (
            <p className="text-xs font-semibold text-[#FF5A5F] animate-in fade-in-50">
              {errorInline}
            </p>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={!esValido || isSaving}
              className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-[#1B7E85] to-[#2EC486] text-white font-extrabold text-base shadow-lg shadow-[#2EC486]/20 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none transition-all flex items-center justify-center gap-2"
            >
              {isSaving ? (
                <>
                  <Sparkles className="size-4 animate-spin" />
                  Creando espacio…
                </>
              ) : (
                "Continuar"
              )}
            </button>
          </div>
        </form>
      </div>

      <p className="text-center text-[11px] text-[#E6EDF3]/40">
        Paso 1 de 3 en Crear espacio
      </p>
    </div>
  );
}
