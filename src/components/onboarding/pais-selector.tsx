"use client";

import { useState, useMemo } from "react";
import { Search, Check, Sparkles, MapPin } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Haptics } from "@/lib/ui/haptics";
import { SoundEngine } from "@/lib/ui/sound-effects";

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

const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  "America/Santo_Domingo": "DO",
  "America/New_York": "US",
  "America/Chicago": "US",
  "America/Denver": "US",
  "America/Los_Angeles": "US",
  "Europe/Madrid": "ES",
  "America/Puerto_Rico": "PR",
  "America/Caracas": "VE",
  "America/Mexico_City": "MX",
  "America/Bogota": "CO",
  "America/Santiago": "CL",
  "America/Argentina/Buenos_Aires": "AR",
  "America/Lima": "PE",
};

function getDetectedPais(): PaisOption | null {
  if (typeof window === "undefined") return null;
  try {
    const userTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const detectedCode = TIMEZONE_TO_COUNTRY[userTz];
    if (detectedCode) {
      return PAISES_CATALOGO.find((p) => p.code === detectedCode) ?? null;
    }
  } catch {
    // Ignorar fallo de detección
  }
  return null;
}

interface PaisSelectorProps {
  value: string;
  onChange: (pais: PaisOption) => void;
}

export function PaisSelector({ value, onChange }: PaisSelectorProps) {
  const [query, setQuery] = useState("");
  const [detectedPais] = useState<PaisOption | null>(getDetectedPais);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const filtrados = useMemo(() => {
    if (!query.trim()) return PAISES_CATALOGO;
    const q = query.toLowerCase();
    return PAISES_CATALOGO.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.currency.toLowerCase().includes(q)
    );
  }, [query]);

  const handleSelect = (p: PaisOption) => {
    onChange(p);
    Haptics.selection();
    SoundEngine.playClick();
  };

  const handleConfirmDetected = () => {
    if (detectedPais) {
      handleSelect(detectedPais);
      setBannerDismissed(true);
      Haptics.stepSuccess();
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Banner Inteligente de Detección Automática (1-Tap) */}
      <AnimatePresence>
        {detectedPais && !bannerDismissed && value !== detectedPais.code && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, height: 0 }}
            className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 rounded-xl border border-[#2EC486]/40 bg-[#2EC486]/10 p-3 text-left"
          >
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-[#2EC486]/20 text-[#2EC486] shrink-0">
                <MapPin className="size-4" />
              </span>
              <div>
                <div className="text-xs font-bold text-foreground flex items-center gap-1">
                  <span>Detectamos tu ubicación:</span>
                  <span>{detectedPais.flag}</span>
                  <span className="text-[#2EC486]">{detectedPais.name}</span>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Moneda predeterminada: {detectedPais.currencySymbol} ({detectedPais.currency})
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleConfirmDetected}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2EC486] px-3 py-1.5 text-xs font-bold text-[#0D1B2A] shadow-sm hover:opacity-95 active:scale-95 transition-all cursor-pointer"
            >
              <Sparkles className="size-3.5" />
              <span>Usar {detectedPais.code}</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Buscador */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar país, moneda (ej. DOP, USD, EUR)..."
          className="w-full rounded-xl border border-border bg-card/60 pl-10 pr-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-[#1B7E85] focus:outline-none focus:ring-2 focus:ring-[#1B7E85]/30 transition-all"
        />
      </div>

      {/* Lista de Países */}
      <div className="max-h-56 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
        {filtrados.map((p) => {
          const isSelected = p.code === value;
          return (
            <button
              key={p.code}
              type="button"
              onClick={() => handleSelect(p)}
              className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left text-xs transition-all border cursor-pointer ${
                isSelected
                  ? "bg-[#1B7E85]/20 border-[#2EC486] text-foreground ring-1 ring-[#2EC486]/30 font-bold"
                  : "bg-card/40 border-border/50 hover:bg-card/80 hover:border-border text-foreground/80"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="text-xl leading-none">{p.flag}</span>
                <div>
                  <div className="font-semibold text-foreground">{p.name}</div>
                  <div className="text-[10px] text-muted-foreground">
                    {p.currency} ({p.currencySymbol}) · {p.timezone.split("/")[1]?.replace(/_/g, " ") || p.timezone}
                  </div>
                </div>
              </div>

              {isSelected && (
                <div className="flex size-5 items-center justify-center rounded-full bg-[#2EC486] text-[#0D1B2A] shadow-sm">
                  <Check className="size-3 stroke-[3]" />
                </div>
              )}
            </button>
          );
        })}

        {filtrados.length === 0 && (
          <div className="text-center py-6 text-xs text-muted-foreground">
            No encontramos ese país en el catálogo inicial.
          </div>
        )}
      </div>
    </div>
  );
}
