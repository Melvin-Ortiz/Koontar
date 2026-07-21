"use client";

import Link from "next/link";
import { ArrowRight, Sparkles, Target } from "lucide-react";

interface MisionCardProps {
  firstActionCompleted?: boolean;
  titulo?: string;
  descripcion?: string;
}

/**
 * Tarjeta de Primera Misión Financiera en el Dashboard.
 * Alimenta su copy desde el motor de reglas de misión (§6.2).
 * Ref: implementation_plan_onboarding_v2.md (Capítulo IV — Primera victoria)
 */
export function MisionCard({
  firstActionCompleted = false,
  titulo = "Tu espacio está listo. Solo falta un pequeño paso.",
  descripcion = "Para empezar a ver tus finanzas en tiempo real, registra tu primer movimiento.",
}: MisionCardProps) {
  if (firstActionCompleted) return null;

  return (
    <div className="relative overflow-hidden rounded-2xl bg-[#12355B] p-4 sm:p-5 text-white shadow-md border-l-4 border-[#2EC486]">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#2EC486]/20 text-[#2EC486]">
            <Target className="size-4" />
          </span>
          <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#2EC486]">
            Primera Misión
          </span>
        </div>
      </div>

      <div className="mt-3 space-y-1">
        <h2 className="text-base font-bold sm:text-lg">{titulo}</h2>
        <p className="text-xs text-white/75 leading-relaxed">{descripcion}</p>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <Link
          href="/movimientos"
          className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1B7E85] to-[#2EC486] px-4 py-2 text-xs font-extrabold text-white shadow-sm active:scale-95 transition-all"
        >
          <Sparkles className="size-3.5" />
          Completar primera misión
          <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}
