"use client";

import { useState, useMemo } from "react";
import { Search, Check, Globe } from "lucide-react";

export interface PaisOption {
  code: string;
  name: string;
  currency: string;
  currencySymbol: string;
  locale: string;
  timezone: string;
  flag: string;
}

export const PAISES_CATALOGO: PaisOption[] = [
  { code: "DO", name: "República Dominicana", currency: "DOP", currencySymbol: "RD$", locale: "es-DO", timezone: "America/Santo_Domingo", flag: "🇩🇴" },
  { code: "US", name: "Estados Unidos", currency: "USD", currencySymbol: "$", locale: "en-US", timezone: "America/New_York", flag: "🇺🇸" },
  { code: "ES", name: "España", currency: "EUR", currencySymbol: "€", locale: "es-ES", timezone: "Europe/Madrid", flag: "🇪🇸" },
  { code: "PR", name: "Puerto Rico", currency: "USD", currencySymbol: "$", locale: "es-PR", timezone: "America/Puerto_Rico", flag: "🇵🇷" },
  { code: "VE", name: "Venezuela", currency: "USD", currencySymbol: "$", locale: "es-VE", timezone: "America/Caracas", flag: "🇻🇪" },
  { code: "MX", name: "México", currency: "MXN", currencySymbol: "$", locale: "es-MX", timezone: "America/Mexico_City", flag: "🇲🇽" },
  { code: "CO", name: "Colombia", currency: "COP", currencySymbol: "$", locale: "es-CO", timezone: "America/Bogota", flag: "🇨🇴" },
  { code: "CL", name: "Chile", currency: "CLP", currencySymbol: "$", locale: "es-CL", timezone: "America/Santiago", flag: "🇨🇱" },
  { code: "AR", name: "Argentina", currency: "ARS", currencySymbol: "$", locale: "es-AR", timezone: "America/Argentina/Buenos_Aires", flag: "🇦🇷" },
  { code: "PE", name: "Perú", currency: "PEN", currencySymbol: "S/", locale: "es-PE", timezone: "America/Lima", flag: "🇵🇪" },
];

interface PaisSelectorProps {
  value: string;
  onChange: (pais: PaisOption) => void;
}

/**
 * Selector de país con autocompletado y países sugeridos al inicio.
 * Ref: implementation_plan_onboarding_v2.md (Sección 2 — Pantalla 3)
 */
export function PaisSelector({ value, onChange }: PaisSelectorProps) {
  const [query, setQuery] = useState("");

  const filtrados = useMemo(() => {
    if (!query.trim()) return PAISES_CATALOGO;
    const q = query.toLowerCase();
    return PAISES_CATALOGO.filter(
      (p) => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q) || p.currency.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div className="space-y-3">
      {/* Buscador */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar país..."
          className="w-full rounded-xl border border-border bg-card/60 pl-10 pr-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-[#1B7E85] focus:outline-none focus:ring-1 focus:ring-[#1B7E85] transition-all"
        />
      </div>

      {/* Lista de sugerencias */}
      <div className="max-h-48 overflow-y-auto space-y-1 rounded-xl border border-border/50 p-1.5 bg-card/30">
        {filtrados.map((p) => {
          const isSelected = p.code === value;
          return (
            <button
              key={p.code}
              type="button"
              onClick={() => onChange(p)}
              className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                isSelected
                  ? "bg-[#1B7E85]/20 text-[#2EC486] font-bold border border-[#1B7E85]/40"
                  : "text-foreground hover:bg-white/5"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="text-base">{p.flag}</span>
                <span className="font-medium">{p.name}</span>
                <span className="text-[10px] text-muted-foreground uppercase">({p.currency})</span>
              </div>
              {isSelected && <Check className="size-4 text-[#2EC486]" />}
            </button>
          );
        })}
        {filtrados.length === 0 && (
          <div className="p-3 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
            <Globe className="size-4" />
            <span>País no encontrado. Se aplicarán parámetros genéricos.</span>
          </div>
        )}
      </div>
    </div>
  );
}
