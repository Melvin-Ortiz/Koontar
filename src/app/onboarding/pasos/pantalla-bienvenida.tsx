"use client";

import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";

interface PantallaBienvenidaProps {
  onSiguiente: () => void;
}

/**
 * Pantalla 1 — Bienvenida
 * Ref: implementation_plan_onboarding_v2.md (Sección 2 — Pantalla 1)
 * Transmite tranquilidad. Duración animación: 1.2s. Botón disponible desde el inicio.
 */
export function PantallaBienvenida({ onSiguiente }: PantallaBienvenidaProps) {
  return (
    <div className="flex flex-col items-center justify-between min-h-[460px] py-4 text-center">
      {/* Brand Header */}
      <div className="space-y-4 animate-in fade-in-50 slide-in-from-bottom-3 duration-500">
        <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-[#12355B] to-[#1B7E85] text-[#2EC486] shadow-lg shadow-[#1B7E85]/20 ring-1 ring-white/10">
          <Sparkles className="size-8" />
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-[#E6EDF3]">
          Koontar
        </h1>
      </div>

      {/* Copy definitivo */}
      <div className="space-y-3 max-w-sm px-2 animate-in fade-in-50 duration-700 delay-200">
        <h2 className="text-xl font-extrabold text-[#E6EDF3]">
          Bienvenido a Koontar.
        </h2>
        <p className="text-sm text-[#E6EDF3]/80 leading-relaxed font-medium">
          Hoy construiremos tu espacio financiero. Nos tomará solo unos minutos.
        </p>
        <p className="text-xs text-[#E6EDF3]/60 leading-normal">
          Todo lo que configures podrá modificarse después.
        </p>
      </div>

      {/* Botones de acción */}
      <div className="w-full space-y-3 pt-4 animate-in fade-in-50 duration-500 delay-300">
        <button
          type="button"
          onClick={onSiguiente}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1B7E85] to-[#2EC486] py-3.5 px-6 text-sm font-extrabold text-white shadow-md hover:opacity-95 active:scale-[0.98] transition-all"
        >
          <span>Comenzar</span>
          <ArrowRight className="size-4" />
        </button>

        <div className="text-center">
          <Link
            href="/login"
            className="text-xs text-[#E6EDF3]/60 hover:text-[#2EC486] transition-colors"
          >
            Ya tengo cuenta — Iniciar sesión
          </Link>
        </div>
      </div>
    </div>
  );
}
