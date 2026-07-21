"use client";

import { useState } from "react";
import { Sparkles, Wallet } from "lucide-react";
import { MilestoneStepper } from "@/components/onboarding/stepper";

interface PantallaSaldoProps {
  nombreCuenta: string;
  currencySymbol: string;
  onGuardarSaldo: (saldo: string, omitido: boolean) => void;
  isSaving: boolean;
}

export function PantallaSaldo({
  nombreCuenta,
  currencySymbol,
  onGuardarSaldo,
  isSaving,
}: PantallaSaldoProps) {
  const [saldo, setSaldo] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onGuardarSaldo(saldo, false);
  };

  const handleOmitir = () => {
    onGuardarSaldo("0.00", true);
  };

  return (
    <div className="flex flex-1 flex-col justify-between px-6 py-6 max-w-md mx-auto w-full">
      <MilestoneStepper milestoneActual={2} />

      <div className="flex-1 flex flex-col justify-center space-y-6 my-auto pt-2">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#1B7E85]/20 text-[#2EC486]">
            <Wallet className="size-6" />
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#E6EDF3] tracking-tight">
            ¿Cuánto dinero tienes actualmente en {nombreCuenta}?
          </h1>
          <p className="text-xs text-[#E6EDF3]/70 max-w-xs mx-auto">
            No tiene que ser exacto. Podrás ajustarlo en cualquier momento.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Input numérico grande estilo tarjeta de saldo */}
          <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-center space-y-2 shadow-inner">
            <label className="text-xs font-semibold text-white/50 block">
              Saldo inicial en {currencySymbol}
            </label>
            <div className="flex items-center justify-center gap-1">
              <span className="text-xl sm:text-2xl font-extrabold text-[#2EC486]">
                {currencySymbol}
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={saldo}
                onChange={(e) => setSaldo(e.target.value)}
                placeholder="0.00"
                className="w-48 text-center text-3xl sm:text-4xl font-extrabold bg-transparent text-white placeholder:text-white/20 focus:outline-none"
                autoFocus
              />
            </div>
          </div>

          <div className="space-y-3">
            <button
              type="submit"
              disabled={isSaving}
              className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-[#1B7E85] to-[#2EC486] text-white font-extrabold text-base shadow-lg shadow-[#2EC486]/20 active:scale-[0.98] disabled:opacity-50 transition-all flex items-center justify-center gap-2"
            >
              {isSaving ? (
                <>
                  <Sparkles className="size-4 animate-spin" />
                  Guardando saldo…
                </>
              ) : (
                "Guardar saldo"
              )}
            </button>

            <button
              type="button"
              onClick={handleOmitir}
              disabled={isSaving}
              className="w-full py-2.5 text-xs font-bold text-white/60 hover:text-white transition-colors text-center"
            >
              Prefiero hacerlo más tarde
            </button>
          </div>
        </form>
      </div>

      <p className="text-center text-[11px] text-[#E6EDF3]/40">
        Paso 2 de 2 en Tu dinero
      </p>
    </div>
  );
}
