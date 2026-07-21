"use client";

import { useState } from "react";
import { ArrowRight, Wallet } from "lucide-react";
import { Stepper } from "@/components/onboarding/stepper";

interface PantallaSaldoProps {
  accountName: string;
  currencySymbol: string;
  initialBalance?: string;
  onSiguiente: (montoString: string, omitido: boolean) => void;
  onAtras: () => void;
  isSaving?: boolean;
}

/**
 * Pantalla 6 — Saldo inicial.
 * Ref: implementation_plan_onboarding_v2.md (Sección 3 — Pantalla 6)
 * No bloquea si el usuario prefiere omitirlo.
 */
export function PantallaSaldo({
  accountName,
  currencySymbol,
  initialBalance = "",
  onSiguiente,
  onAtras,
  isSaving,
}: PantallaSaldoProps) {
  const [monto, setMonto] = useState(initialBalance);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSiguiente(monto || "0", false);
  };

  const handleOmitir = () => {
    onSiguiente("0", true);
  };

  return (
    <div className="space-y-5">
      <Stepper currentMilestone="dinero" />

      <div className="space-y-1.5 text-center">
        <h2 className="text-xl font-extrabold text-foreground tracking-tight">
          ¿Cuánto dinero tienes actualmente en {accountName || "tu cuenta principal"}?
        </h2>
        <p className="text-xs text-muted-foreground">
          No tiene que ser exacto. Podrás ajustarlo en cualquier momento.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="relative max-w-xs mx-auto">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-[#1B7E85]">
            {currencySymbol}
          </span>
          <input
            type="text"
            inputMode="decimal"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            placeholder="0.00"
            className="w-full rounded-2xl border-2 border-[#1B7E85]/40 bg-card py-4 pl-12 pr-4 text-center text-2xl font-extrabold text-foreground placeholder:text-muted-foreground/40 focus:border-[#2EC486] focus:outline-none focus:ring-2 focus:ring-[#2EC486]/30 transition-all"
          />
        </div>

        <div className="space-y-3 pt-2">
          <button
            type="submit"
            disabled={isSaving}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1B7E85] to-[#2EC486] py-3.5 px-4 text-xs font-extrabold text-white shadow-md active:scale-95 transition-all disabled:opacity-50"
          >
            <span>{isSaving ? "Guardando..." : "Guardar saldo de partida"}</span>
            <ArrowRight className="size-4" />
          </button>

          <button
            type="button"
            onClick={handleOmitir}
            disabled={isSaving}
            className="w-full text-center text-xs font-semibold text-muted-foreground hover:text-foreground py-1 transition-colors"
          >
            Prefiero hacerlo más tarde
          </button>
        </div>

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={onAtras}
            className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted"
          >
            Atrás
          </button>
        </div>
      </form>
    </div>
  );
}
