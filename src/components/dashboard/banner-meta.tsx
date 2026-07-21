"use client";

import { useState } from "react";
import { ShieldCheck, X, ArrowRight, HelpCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { FaseMetas } from "@/app/onboarding/configuracion/fase-metas";
import { dismissBannerAction } from "@/lib/queries/onboarding";

/**
 * Banner contextual para definir la primera meta (Fondo de Emergencia).
 * Ref: implementation_plan_onboarding_v2.md (Capítulo 4.3 y 5.1)
 */
export function BannerMeta() {
  const [descartado, setDescartado] = useState(false);
  const [mostrarPorQue, setMostrarPorQue] = useState(false);
  const [mostrarConfigurador, setMostrarConfigurador] = useState(false);

  const handleDismiss = async () => {
    setDescartado(true);
    await dismissBannerAction("meta-emergencia", "meta", 7);
  };

  if (descartado) return null;

  if (mostrarConfigurador) {
    return (
      <div className="animate-in fade-in duration-300">
        <FaseMetas
          onCompletar={() => {
            setMostrarConfigurador(false);
            setDescartado(true);
          }}
          onCancelar={handleDismiss}
        />
      </div>
    );
  }

  return (
    <Card className="relative overflow-hidden p-4 border-[#2EC486]/30 bg-[#2EC486]/10 space-y-3">
      <button
        type="button"
        onClick={handleDismiss}
        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground p-1"
        aria-label="Ahora no — 7 días"
      >
        <X className="size-4" />
      </button>

      {/* Elemento 1: Qué recomienda */}
      <div className="flex items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#2EC486] text-white">
          <ShieldCheck className="size-4" />
        </span>
        <div>
          <h3 className="text-sm font-bold">¿Tienes algún objetivo financiero?</h3>
          {/* Elemento 2: Por qué */}
          <p className="text-[11px] text-muted-foreground">
            Con base en lo que nos indicaste, una buena primera meta es construir tu Fondo de Emergencia de 3 meses.
          </p>
        </div>
      </div>

      {/* Elemento 3: Qué cambiará si acepta */}
      <p className="text-xs text-foreground/80 leading-snug">
        <strong>¿Qué cambiará?</strong> Crearemos una meta editable de ahorro con fecha estimada basada en lo que puedas apartar mensualmente.
      </p>

      {/* Elemento 4: Tres acciones (Aceptar / Modificar / Ahora no) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMostrarConfigurador(true)}
            className="flex items-center gap-1 rounded-lg bg-[#2EC486] px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#2EC486]/90 transition-colors"
          >
            Comenzar
            <ArrowRight className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMostrarConfigurador(true)}
            className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
          >
            Otra meta
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="text-xs font-semibold text-muted-foreground hover:text-foreground px-2 py-1"
          >
            Ahora no
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMostrarPorQue((v) => !v)}
          className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground hover:text-primary transition-colors"
        >
          <HelpCircle className="size-3.5" />
          ¿Por qué esta recomendación?
        </button>
      </div>

      {mostrarPorQue && (
        <div className="rounded-lg bg-card p-3 border border-border text-xs space-y-1.5 animate-in fade-in-50">
          <p className="font-bold text-foreground">Explicación transparente:</p>
          <ul className="list-disc list-inside space-y-0.5 text-muted-foreground text-[11px]">
            <li><strong>Regla aplicada:</strong> Meta-001 (Fondo de Emergencia)</li>
            <li><strong>Datos utilizados:</strong> Espacio recién inicializado sin meta activa</li>
            <li><strong>Resultado:</strong> Un fondo de emergencia te da un colchón antes de cualquier otra estrategia y evita el uso de tarjetas de crédito ante emergencias.</li>
          </ul>
        </div>
      )}
    </Card>
  );
}
