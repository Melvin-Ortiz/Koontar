"use client";

import { Check, ShieldCheck } from "lucide-react";
import type { PaisOption } from "./pais-selector";

interface ResumenRegionalProps {
  pais: PaisOption;
}

/**
 * Cuadro de transparencia post-selección de país.
 * Ref: implementation_plan_onboarding_v2.md (Sección 2 — Pantalla 3)
 */
export function ResumenRegional({ pais }: ResumenRegionalProps) {
  return (
    <div className="rounded-xl bg-card/60 p-4 border border-[#1B7E85]/30 space-y-2.5 text-xs text-foreground/90 animate-in fade-in-50 duration-300">
      <div className="flex items-center gap-2 font-bold text-[#2EC486]">
        <ShieldCheck className="size-4" />
        <span>Con esta selección configuraremos automáticamente:</span>
      </div>

      <ul className="space-y-1.5 text-muted-foreground pl-1 text-[11px]">
        <li className="flex items-center gap-2">
          <Check className="size-3.5 text-[#2EC486] shrink-0" />
          <span>
            <strong className="text-foreground">{pais.currency} ({pais.currencySymbol})</strong> como moneda principal
          </span>
        </li>
        <li className="flex items-center gap-2">
          <Check className="size-3.5 text-[#2EC486] shrink-0" />
          <span>
            Formato regional (<strong className="text-foreground">{pais.currencySymbol}1,500.00</strong>)
          </span>
        </li>
        <li className="flex items-center gap-2">
          <Check className="size-3.5 text-[#2EC486] shrink-0" />
          <span>
            Zona horaria (<strong className="text-foreground">{pais.timezone}</strong>)
          </span>
        </li>
        <li className="flex items-center gap-2">
          <Check className="size-3.5 text-[#2EC486] shrink-0" />
          <span>Bancos locales disponibles para tus cuentas</span>
        </li>
      </ul>

      <p className="text-[10px] text-muted-foreground italic border-t border-border/40 pt-2">
        Todo puede modificarse después en Configuración.
      </p>
    </div>
  );
}
