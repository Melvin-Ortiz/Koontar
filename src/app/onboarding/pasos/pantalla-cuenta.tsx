"use client";

import { useState } from "react";
import { ArrowRight, Landmark, Banknote, Wallet } from "lucide-react";
import { motion } from "framer-motion";
import { Stepper } from "@/components/onboarding/stepper";
import { BancoSelector, type BancoItem } from "@/components/onboarding/banco-selector";
import { Haptics } from "@/lib/ui/haptics";
import { SoundEngine } from "@/lib/ui/sound-effects";

interface PantallaCuentaProps {
  countryCode: string;
  bancos: BancoItem[];
  initialType?: string;
  initialName?: string;
  initialBankId?: string | null;
  onSiguiente: (datos: { accountType: string; accountName: string; bankId: string | null }) => void;
  onAtras: () => void;
  isSaving?: boolean;
}

const TIPOS_CUENTA = [
  { id: "bancaria", label: "Cuenta bancaria", icon: Landmark, defaultName: "Cuenta Principal" },
  { id: "efectivo", label: "Efectivo", icon: Banknote, defaultName: "Efectivo en mano" },
  { id: "billetera_digital", label: "Billetera digital", icon: Wallet, defaultName: "Billetera Digital" },
];

export function PantallaCuenta({
  countryCode,
  bancos,
  initialType = "bancaria",
  initialName = "",
  initialBankId = null,
  onSiguiente,
  onAtras,
  isSaving,
}: PantallaCuentaProps) {
  const [accountType, setAccountType] = useState(initialType);
  const [bankId, setBankId] = useState<string | null>(initialBankId);
  const [accountName, setAccountName] = useState(
    initialName || TIPOS_CUENTA.find((t) => t.id === initialType)?.defaultName || "Cuenta Principal"
  );

  const handleTypeSelect = (tipoId: string) => {
    setAccountType(tipoId);
    const def = TIPOS_CUENTA.find((t) => t.id === tipoId)?.defaultName || "Cuenta";
    setAccountName(def);
    if (tipoId !== "bancaria") {
      setBankId(null);
    }
    Haptics.selection();
    SoundEngine.playClick();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    Haptics.stepSuccess();
    SoundEngine.playStepSuccess();
    onSiguiente({
      accountType,
      accountName: accountName.trim() || "Cuenta Principal",
      bankId: accountType === "bancaria" ? bankId : null,
    });
  };

  return (
    <div className="space-y-5">
      <Stepper currentMilestone="dinero" />

      <div className="space-y-1.5 text-center">
        <h2 className="text-xl sm:text-2xl font-black text-foreground tracking-tight">
          ¿Dónde administras la mayor parte de tu dinero?
        </h2>
        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
          Esta será la primera cuenta activa y el punto de partida de tu balance financiero.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Selector de Tipo visual con micro-escalado */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {TIPOS_CUENTA.map((t) => {
            const Icon = t.icon;
            const isSelected = accountType === t.id;
            return (
              <motion.button
                key={t.id}
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => handleTypeSelect(t.id)}
                className={`flex flex-col items-center justify-center gap-2 rounded-2xl p-3 text-center transition-all border cursor-pointer ${
                  isSelected
                    ? "bg-[#1B7E85]/20 border-[#2EC486] text-foreground ring-2 ring-[#2EC486]/30 shadow-md shadow-[#2EC486]/10"
                    : "bg-card/50 border-border/60 hover:border-border hover:bg-card/80 text-foreground/80"
                }`}
              >
                <span
                  className={`flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                    isSelected ? "bg-[#2EC486] text-[#0D1B2A] shadow-sm" : "bg-muted/70 text-muted-foreground"
                  }`}
                >
                  <Icon className="size-5" />
                </span>
                <span className="text-xs font-bold leading-tight">{t.label}</span>
              </motion.button>
            );
          })}
        </div>

        {/* Si elige Banco → Selector de Banco enriquecido */}
        {accountType === "bancaria" && (
          <BancoSelector
            countryCode={countryCode}
            bancos={bancos}
            value={bankId}
            onChange={(bId, bNombre) => {
              setBankId(bId);
              if (bNombre) setAccountName(bNombre);
            }}
          />
        )}

        {/* Nombre de la cuenta */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-foreground block">
            Nombre de la cuenta (puedes personalizarlo):
          </label>
          <input
            type="text"
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            placeholder="Ej: Cuenta Nomina Popular"
            className="w-full rounded-xl border border-border bg-card/60 px-4 py-3 text-sm font-semibold text-foreground placeholder:text-muted-foreground/40 focus:border-[#2EC486] focus:outline-none focus:ring-2 focus:ring-[#2EC486]/20 transition-all"
          />
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              Haptics.selection();
              SoundEngine.playClick();
              onAtras();
            }}
            className="rounded-xl border border-border/70 px-4 py-3 text-xs font-semibold text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-colors cursor-pointer"
          >
            Atrás
          </button>
          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={isSaving}
            className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1B7E85] to-[#2EC486] py-3.5 px-4 text-xs font-black text-white shadow-md shadow-[#2EC486]/20 transition-all disabled:opacity-50 cursor-pointer"
          >
            <span>{isSaving ? "Guardando..." : "Continuar"}</span>
            <ArrowRight className="size-4" />
          </motion.button>
        </div>
      </form>
    </div>
  );
}
