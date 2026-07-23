"use client";

import { useState } from "react";
import { PieChart, Check } from "lucide-react";

interface FasePresupuestoProps {
  onCompletar?: (datos: { metodo: string; necesidadesPct: number; deseosPct: number; ahorroPct: number }) => void;
  onCancelar?: () => void;
}

/**
 * Fase de Presupuesto (Reubicado fuera del wizard).
 * Invocado desde banner-presupuesto.tsx en el Dashboard.
 * Ref: implementation_plan_onboarding_v2.md (Sección 0.3 y 8)
 */
export function FasePresupuesto({ onCompletar, onCancelar }: FasePresupuestoProps) {
  const [metodo, setMetodo] = useState<"50-30-20" | "70-20-10" | "custom">("50-30-20");
  const [necesidades, setNecesidades] = useState(50);
  const [deseos, setDeseos] = useState(30);
  const [ahorro, setAhorro] = useState(20);

  const handleMetodoChange = (nuevo: "50-30-20" | "70-20-10" | "custom") => {
    setMetodo(nuevo);
    if (nuevo === "50-30-20") {
      setNecesidades(50);
      setDeseos(30);
      setAhorro(20);
    } else if (nuevo === "70-20-10") {
      setNecesidades(70);
      setDeseos(20);
      setAhorro(10);
    }
  };

  const sumaPct = necesidades + deseos + ahorro;
  const sumaValida = metodo !== "custom" || sumaPct === 100;

  const handleGuardar = () => {
    if (!sumaValida) return;
    if (onCompletar) {
      onCompletar({
        metodo,
        necesidadesPct: necesidades,
        deseosPct: deseos,
        ahorroPct: ahorro,
      });
    }
  };

  return (
    <div className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-lg max-w-lg mx-auto">
      <div className="flex items-center gap-2.5 text-primary">
        <span className="flex size-9 items-center justify-center rounded-xl bg-primary/10">
          <PieChart className="size-5" />
        </span>
        <div>
          <h2 className="text-base font-bold text-foreground">Configurar método de presupuesto</h2>
          <p className="text-xs text-muted-foreground">Distribuye tus ingresos para equilibrar tus finanzas.</p>
        </div>
      </div>

      {/* Selectores de regla */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => handleMetodoChange("50-30-20")}
          className={`rounded-xl p-3 text-center border transition-all ${
            metodo === "50-30-20"
              ? "bg-primary/15 border-primary text-primary font-bold"
              : "border-border/60 hover:bg-muted text-muted-foreground"
          }`}
        >
          <span className="block text-xs">50 / 30 / 20</span>
          <span className="block text-[10px] opacity-75">Recomendado</span>
        </button>

        <button
          type="button"
          onClick={() => handleMetodoChange("70-20-10")}
          className={`rounded-xl p-3 text-center border transition-all ${
            metodo === "70-20-10"
              ? "bg-primary/15 border-primary text-primary font-bold"
              : "border-border/60 hover:bg-muted text-muted-foreground"
          }`}
        >
          <span className="block text-xs">70 / 20 / 10</span>
          <span className="block text-[10px] opacity-75">Conservador</span>
        </button>

        <button
          type="button"
          onClick={() => handleMetodoChange("custom")}
          className={`rounded-xl p-3 text-center border transition-all ${
            metodo === "custom"
              ? "bg-primary/15 border-primary text-primary font-bold"
              : "border-border/60 hover:bg-muted text-muted-foreground"
          }`}
        >
          <span className="block text-xs">Personalizado</span>
          <span className="block text-[10px] opacity-75">Tus reglas</span>
        </button>
      </div>

      {/* Barras de distribución */}
      <div className="space-y-4 rounded-xl bg-muted/40 p-4">
        <div className="space-y-1">
          <div className="flex justify-between text-xs font-semibold">
            <span className="text-chart-1">Necesidades básicas</span>
            <span>{necesidades}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={necesidades}
            disabled={metodo !== "custom"}
            onChange={(e) => setNecesidades(Number(e.target.value))}
            className="w-full accent-chart-1 cursor-pointer disabled:opacity-50"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-xs font-semibold">
            <span className="text-chart-4">Deseos y estilo de vida</span>
            <span>{deseos}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={deseos}
            disabled={metodo !== "custom"}
            onChange={(e) => setDeseos(Number(e.target.value))}
            className="w-full accent-chart-4 cursor-pointer disabled:opacity-50"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-xs font-semibold">
            <span className="text-positive">Ahorro y metas</span>
            <span>{ahorro}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={ahorro}
            disabled={metodo !== "custom"}
            onChange={(e) => setAhorro(Number(e.target.value))}
            className="w-full accent-positive cursor-pointer disabled:opacity-50"
          />
        </div>
      </div>

      {!sumaValida && (
        <p className="text-xs font-semibold text-negative">
          La suma debe ser 100% (actualmente {sumaPct}%).
        </p>
      )}

      <div className="flex items-center justify-end gap-2 pt-2">
        {onCancelar && (
          <button
            type="button"
            onClick={onCancelar}
            className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted"
          >
            Ahora no
          </button>
        )}
        <button
          type="button"
          onClick={handleGuardar}
          disabled={!sumaValida}
          className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-extrabold text-primary-foreground shadow-sm hover:bg-primary/90 transition-all disabled:opacity-50 disabled:pointer-events-none"
        >
          <Check className="size-3.5" />
          Aplicar presupuesto
        </button>
      </div>
    </div>
  );
}
