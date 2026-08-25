"use client";

import { useState } from "react";
import { ShieldCheck, Check } from "lucide-react";
import { GrupoCampo } from "@/components/ui/grupo-campo";

interface FaseMetasProps {
  onCompletar?: (datos: { tipoMeta: string; montoObjetivo: number }) => void;
  onCancelar?: () => void;
}

/**
 * Fase de Metas (Reubicado fuera del wizard).
 * Invocado desde banner-meta.tsx en el Dashboard.
 * Ref: implementation_plan_onboarding_v2.md (Sección 0.3 y 8)
 */
export function FaseMetas({ onCompletar, onCancelar }: FaseMetasProps) {
  const [tipoMeta, setTipoMeta] = useState("emergencia");
  const [monto, setMonto] = useState("50000");

  const handleGuardar = () => {
    if (onCompletar) {
      onCompletar({
        tipoMeta,
        montoObjetivo: Number(monto) || 0,
      });
    }
  };

  return (
    <div className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-lg max-w-lg mx-auto">
      <div className="flex items-center gap-2.5 text-positive">
        <span className="flex size-9 items-center justify-center rounded-xl bg-positive/10">
          <ShieldCheck className="size-5" />
        </span>
        <div>
          <h2 className="text-base font-bold text-foreground">Definir primera meta financiera</h2>
          <p className="text-xs text-muted-foreground">Un fondo de emergencia te da tranquilidad ante imprevistos.</p>
        </div>
      </div>

      <div className="space-y-3">
        <GrupoCampo
          etiqueta="Selecciona el tipo de meta:"
          etiquetaClassName="text-xs font-semibold normal-case tracking-normal text-foreground"
          className="gap-3"
        >
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setTipoMeta("emergencia")}
            aria-pressed={tipoMeta === "emergencia"}
            className={`rounded-xl p-3 text-left border transition-all ${
              tipoMeta === "emergencia"
                ? "bg-positive/15 border-positive text-foreground font-bold"
                : "border-border/60 hover:bg-muted text-muted-foreground"
            }`}
          >
            <span className="block text-xs">Fondo de Emergencia</span>
            <span className="block text-[10px] opacity-75">3 meses de gastos</span>
          </button>

          <button
            type="button"
            onClick={() => setTipoMeta("ahorro")}
            aria-pressed={tipoMeta === "ahorro"}
            className={`rounded-xl p-3 text-left border transition-all ${
              tipoMeta === "ahorro"
                ? "bg-positive/15 border-positive text-foreground font-bold"
                : "border-border/60 hover:bg-muted text-muted-foreground"
            }`}
          >
            <span className="block text-xs">Meta de Compra</span>
            <span className="block text-[10px] opacity-75">Viaje o artículo</span>
          </button>

          <button
            type="button"
            onClick={() => setTipoMeta("inversion")}
            aria-pressed={tipoMeta === "inversion"}
            className={`rounded-xl p-3 text-left border transition-all ${
              tipoMeta === "inversion"
                ? "bg-positive/15 border-positive text-foreground font-bold"
                : "border-border/60 hover:bg-muted text-muted-foreground"
            }`}
          >
            <span className="block text-xs">Fondo de Inversión</span>
            <span className="block text-[10px] opacity-75">Crecer patrimonio</span>
          </button>
          </div>
        </GrupoCampo>

        <label className="space-y-1.5 pt-2">
          <span className="text-xs font-semibold text-foreground">Monto objetivo sugerido:</span>
          <input
            type="number"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            placeholder="50000"
            className="w-full rounded-xl border border-border bg-card px-4 py-2.5 text-sm text-foreground focus:border-positive focus:outline-none"
          />
        </label>
      </div>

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
          className="flex items-center gap-1.5 rounded-xl bg-positive px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-positive/90 transition-all"
        >
          <Check className="size-3.5" />
          Crear meta
        </button>
      </div>
    </div>
  );
}
