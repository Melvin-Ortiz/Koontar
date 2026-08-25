"use client";

import { useState } from "react";
import { ArrowRight, Landmark, Banknote, Wallet } from "lucide-react";
import { Stepper } from "@/components/onboarding/stepper";
import { BancoSelector, type BancoItem } from "@/components/onboarding/banco-selector";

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

// Los `id` deben coincidir exactamente con el enum `tipo_cuenta` de Postgres
// (bancaria|efectivo|billetera_digital|bolsillo_virtual|inversion) -- estos
// tres son los mismos valores que ya usa correctamente
// src/app/(app)/cuentas/crear-cuenta-dialog.tsx. bolsillo_virtual e inversion
// no aplican a la primera cuenta del onboarding (requieren cuenta padre /
// no son la cuenta principal).
const TIPOS_CUENTA = [
  { id: "bancaria", label: "Cuenta bancaria", icon: Landmark, defaultName: "Cuenta Principal" },
  { id: "efectivo", label: "Efectivo", icon: Banknote, defaultName: "Efectivo en mano" },
  { id: "billetera_digital", label: "Billetera digital (m-wallet)", icon: Wallet, defaultName: "Billetera Digital" },
];

/**
 * Pantalla 5 — Primera cuenta
 * Ref: implementation_plan_onboarding_v2.md (Sección 3 — Pantalla 5)
 */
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
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
        <h2 className="text-xl font-extrabold text-foreground tracking-tight">
          ¿Dónde administras la mayor parte de tu dinero?
        </h2>
        <p className="text-xs text-muted-foreground">
          Esta será la primera cuenta activa de tu espacio financiero.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Selector de Tipo visual */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {TIPOS_CUENTA.map((t) => {
            const Icon = t.icon;
            const isSelected = accountType === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleTypeSelect(t.id)}
                className={`flex items-center gap-3 rounded-xl p-3 text-left transition-all border ${
                  isSelected
                    ? "bg-[#1B7E85]/15 border-[#2EC486] text-foreground ring-1 ring-[#2EC486]/30 font-bold"
                    : "bg-card border-border/60 hover:border-border text-foreground/80"
                }`}
              >
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${
                    isSelected ? "bg-[#2EC486] text-[#0D1B2A]" : "bg-muted text-muted-foreground"
                  }`}
                >
                  <Icon className="size-4" />
                </span>
                <span className="text-xs">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Si elige Banco → Selector de Banco filtrado por país */}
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
        <label className="space-y-1.5">
          <span className="text-xs font-semibold text-foreground">
            Nombre de la cuenta (puedes cambiarlo):
          </span>
          <input
            type="text"
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            placeholder="Ej: Cuenta Nomina Popular"
            className="w-full rounded-xl border border-border bg-card px-4 py-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-[#1B7E85] focus:outline-none"
          />
        </label>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={onAtras}
            className="rounded-xl border border-border px-4 py-3 text-xs font-semibold text-muted-foreground hover:bg-muted"
          >
            Atrás
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1B7E85] to-[#2EC486] py-3 px-4 text-xs font-extrabold text-white shadow-md active:scale-95 transition-all disabled:opacity-50"
          >
            <span>{isSaving ? "Guardando..." : "Continuar"}</span>
            <ArrowRight className="size-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
