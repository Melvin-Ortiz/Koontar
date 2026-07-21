"use client";

import Link from "next/link";
import { ArrowRight, Sparkles, Target } from "lucide-react";

interface MisionCardProps {
  firstActionCompleted?: boolean;
}

/**
 * Tarjeta de Primera Misión Financiera en el Dashboard.
 * Ref: implementation_plan_onboarding_v2.md (Capítulo IV — Primera victoria)
 *
 * No invoca RegistrarSheet directamente porque necesitaría cuentas/categorías
 * del servidor. En su lugar, enlaza a /movimientos donde el formulario ya
 * tiene acceso a todos los datos necesarios.
 */
export function MisionCard({ firstActionCompleted = false }: MisionCardProps) {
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
        <h2 className="text-base font-bold sm:text-lg">
          Tu espacio está listo. Solo falta un pequeño paso.
        </h2>
        <p className="text-xs text-white/75 leading-relaxed">
          Para empezar a ver tus finanzas, registra tu primer movimiento.
        </p>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <Link
          href="/movimientos"
          className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1B7E85] to-[#2EC486] px-4 py-2 text-xs font-extrabold text-white shadow-sm active:scale-95 transition-all"
        >
          <Sparkles className="size-3.5" />
          Registrar primer movimiento
          <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}
