"use client";

import { useState } from "react";
import { ShieldCheck, X, ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { FaseMetas } from "@/app/onboarding/configuracion/fase-metas";

/**
 * Banner contextual para definir la primera meta (Fondo de Emergencia).
 * Ref: implementation_plan_onboarding_v2.md (Capítulo 4.3 y 5.1)
 */
export function BannerMeta() {
  const [descartado, setDescartado] = useState(false);
  const [mostrarConfigurador, setMostrarConfigurador] = useState(false);

  if (descartado) return null;

  if (mostrarConfigurador) {
    return (
      <div className="animate-in fade-in duration-300">
        <FaseMetas
          onCompletar={() => {
            setMostrarConfigurador(false);
            setDescartado(true);
          }}
          onCancelar={() => setMostrarConfigurador(false)}
        />
      </div>
    );
  }

  return (
    <Card className="relative overflow-hidden p-4 border-[#2EC486]/30 bg-[#2EC486]/10 space-y-3">
      <button
        type="button"
        onClick={() => setDescartado(true)}
        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground p-1"
        aria-label="Ahora no"
      >
        <X className="size-4" />
      </button>

      <div className="flex items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#2EC486] text-white">
          <ShieldCheck className="size-4" />
        </span>
        <div>
          <h3 className="text-sm font-bold">¿Tienes algún objetivo financiero?</h3>
          <p className="text-[11px] text-muted-foreground">
            Una buena primera meta es construir tu Fondo de Emergencia de 3 meses.
          </p>
        </div>
      </div>

      <p className="text-xs text-foreground/80 leading-snug">
        <strong>¿Por qué?</strong> Te da un colchón seguro contra imprevistos antes de cualquier otra inversión. Evita que uses tarjetas de crédito ante emergencias.
      </p>

      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => setMostrarConfigurador(true)}
          className="flex items-center gap-1 rounded-lg bg-[#2EC486] px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#2EC486]/90 transition-colors"
        >
          Crear fondo de emergencia
          <ArrowRight className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setDescartado(true)}
          className="text-xs font-semibold text-muted-foreground hover:text-foreground px-2 py-1"
        >
          Ahora no
        </button>
      </div>
    </Card>
  );
}
