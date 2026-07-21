"use client";

import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { Stepper } from "@/components/onboarding/stepper";

interface PantallaNombreProps {
  initialValue: string;
  onSiguiente: (nombre: string) => void;
  onAtras: () => void;
  isSaving?: boolean;
}

/**
 * Pantalla 2 — Nombre del espacio
 * Ref: implementation_plan_onboarding_v2.md (Sección 2 — Pantalla 2)
 */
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
    setTimeout(() => {
      onSiguiente(val);
    }, 150);
  };

  return (
    <div className="space-y-6">
      <Stepper currentMilestone="espacio" />

      <div className="space-y-2 text-center">
        <h2 className="text-xl font-extrabold text-foreground tracking-tight">
          ¿Cómo quieres llamar a tu espacio financiero?
        </h2>
        <p className="text-xs text-muted-foreground">
          Este será el lugar donde administrarás tu dinero. Puedes cambiarlo cuando quieras.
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
            className={`w-full rounded-xl border bg-card px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none transition-all ${
              error
                ? "border-destructive ring-1 ring-destructive"
                : "border-[#1B7E85]/40 focus:border-[#1B7E85] focus:ring-1 focus:ring-[#1B7E85]"
            }`}
          />
          {mostrarCheck && (
            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 flex size-6 items-center justify-center rounded-full bg-[#2EC486] text-[#0D1B2A] animate-in zoom-in-50">
              <Check className="size-4 stroke-[3]" />
            </span>
          )}
        </div>

        {error && <p className="text-xs font-medium text-destructive">{error}</p>}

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
