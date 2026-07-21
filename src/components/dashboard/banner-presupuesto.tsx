"use client";

import { useState } from "react";
import { PieChart, X, ArrowRight, HelpCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { FasePresupuesto } from "@/app/onboarding/configuracion/fase-presupuesto";
import { dismissBannerAction } from "@/lib/queries/onboarding";

/**
 * Banner de Presupuesto 50/30/20 con los 4 elementos obligatorios de transparencia.
 * Ref: implementation_plan_onboarding_v2.md (Capítulo 4.3 y 5.1)
 */
export function BannerPresupuesto() {
  const [descartado, setDescartado] = useState(false);
  const [mostrarPorQue, setMostrarPorQue] = useState(false);
  const [mostrarConfigurador, setMostrarConfigurador] = useState(false);

  const handleDismiss = async () => {
    setDescartado(true);
    await dismissBannerAction("presupuesto-503020", "presupuesto", 7);
  };

  if (descartado) return null;

  if (mostrarConfigurador) {
    return (
      <div className="animate-in fade-in duration-300">
        <FasePresupuesto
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
    <Card className="relative overflow-hidden p-4 border-primary/30 bg-primary-subtle/30 space-y-3">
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
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <PieChart className="size-4" />
        </span>
        <div>
          <h3 className="text-sm font-bold">Configura tu método de presupuesto (50/30/20)</h3>
          {/* Elemento 2: Por qué (oración basada en datos del usuario) */}
          <p className="text-[11px] text-muted-foreground">
            Con base en lo que nos indicaste (frecuencia de ingresos), el método 50/30/20 es el punto de partida más simple para organizar tus gastos.
          </p>
        </div>
      </div>

      {/* Elemento 3: Qué cambiará si acepta */}
      <p className="text-xs text-foreground/80 leading-snug">
        <strong>¿Qué cambiará?</strong> Crearemos automáticamente 3 metas de gasto (50% Necesidades, 30% Deseos, 20% Ahorro) que podrás ajustar en detalle cuando quieras.
      </p>

      {/* Elemento 4: Tres acciones (Aceptar / Modificar / Ahora no) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMostrarConfigurador(true)}
            className="flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow-xs hover:bg-primary/90 transition-colors"
          >
            Aceptar — 2 min
            <ArrowRight className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMostrarConfigurador(true)}
            className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
          >
            Modificar propuesta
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
            <li><strong>Regla aplicada:</strong> Presupuesto-001 (50/30/20)</li>
            <li><strong>Datos utilizados:</strong> Frecuencia de ingresos quincenal / mensual</li>
            <li><strong>Resultado:</strong> Sin presupuesto activo, el método 50/30/20 es el modelo estadísticamente más equilibrado para evitar sobrecostos en consumos libres.</li>
          </ul>
        </div>
      )}
    </Card>
  );
}
