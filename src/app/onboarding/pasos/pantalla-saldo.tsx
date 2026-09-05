"use client";

import { useState } from "react";
import { ArrowRight, HelpCircle } from "lucide-react";
import { motion } from "framer-motion";
import { Stepper } from "@/components/onboarding/stepper";
import { FluidCurrencyInput } from "@/components/onboarding/fluid-currency-input";
import { Haptics } from "@/lib/ui/haptics";
import { SoundEngine } from "@/lib/ui/sound-effects";

interface PantallaSaldoProps {
  accountName: string;
  currencySymbol: string;
  initialBalance?: string;
  onSiguiente: (montoString: string, omitido: boolean) => void;
  onAtras: () => void;
  isSaving?: boolean;
}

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
    Haptics.stepSuccess();
    SoundEngine.playStepSuccess();
    onSiguiente(monto || "0", false);
  };

  const handleOmitir = () => {
    Haptics.selection();
    SoundEngine.playClick();
    onSiguiente("0", true);
  };

  return (
    <div className="space-y-5">
      <Stepper currentMilestone="dinero" />

      <div className="space-y-1.5 text-center">
        <h2 className="text-xl sm:text-2xl font-black text-foreground tracking-tight">
          ¿Cuánto dinero tienes actualmente en {accountName || "tu cuenta principal"}?
        </h2>
        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
          No tiene que ser una cifra exacta al centavo. Podrás conciliarla o ajustarla en cualquier momento.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <FluidCurrencyInput
          value={monto}
          currencySymbol={currencySymbol}
          onChange={setMonto}
          disabled={isSaving}
        />

        {/* Mensaje de tranquilidad psicológica */}
        <div className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground/70">
          <HelpCircle className="size-3.5 text-[#1B7E85]" />
          <span>El 80% de los usuarios ajusta este saldo tras su primera semana</span>
        </div>

        <div className="space-y-3 pt-2">
          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={isSaving}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1B7E85] to-[#2EC486] py-3.5 px-4 text-xs font-black text-white shadow-md shadow-[#2EC486]/20 transition-all disabled:opacity-50 cursor-pointer"
          >
            <span>{isSaving ? "Guardando..." : "Guardar saldo de partida"}</span>
            <ArrowRight className="size-4" />
          </motion.button>

          <button
            type="button"
            onClick={handleOmitir}
            disabled={isSaving}
            className="w-full text-center text-xs font-semibold text-muted-foreground hover:text-foreground py-1 transition-colors cursor-pointer"
          >
            Prefiero hacerlo más tarde (Empezar en 0)
          </button>
        </div>

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={() => {
              Haptics.selection();
              SoundEngine.playClick();
              onAtras();
            }}
            className="rounded-xl border border-border/70 px-4 py-2.5 text-xs font-semibold text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-colors cursor-pointer"
          >
            Atrás
          </button>
        </div>
      </form>
    </div>
  );
}
