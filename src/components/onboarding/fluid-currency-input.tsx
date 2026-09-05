"use client";

import { useId } from "react";
import { motion } from "framer-motion";
import { Haptics } from "@/lib/ui/haptics";
import { SoundEngine } from "@/lib/ui/sound-effects";

interface FluidCurrencyInputProps {
  value: string;
  currencySymbol: string;
  onChange: (val: string) => void;
  disabled?: boolean;
}

const PRESET_AMOUNTS = [
  { label: "Empezar en 0", value: "0" },
  { label: "10,000", value: "10000" },
  { label: "50,000", value: "50000" },
  { label: "100,000", value: "100000" },
];

export function FluidCurrencyInput({
  value,
  currencySymbol,
  onChange,
  disabled = false,
}: FluidCurrencyInputProps) {
  const inputId = useId();

  // Calcular tamaño de fuente fluido según longitud para evitar recortes
  const rawLen = value.length;
  const fontSizeClass =
    rawLen > 11
      ? "text-2xl sm:text-3xl"
      : rawLen > 8
      ? "text-3xl sm:text-4xl"
      : "text-4xl sm:text-5xl";

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value;
    // Permitir solo números y punto o coma decimal
    val = val.replace(/[^0-9.]/g, "");

    // Evitar múltiples puntos decimales
    const parts = val.split(".");
    if (parts.length > 2) {
      val = parts[0] + "." + parts.slice(1).join("");
    }

    onChange(val);
    Haptics.selection();
    SoundEngine.playClick();
  };

  const handleSelectPreset = (presetVal: string) => {
    onChange(presetVal);
    Haptics.selection();
    SoundEngine.playClick();
  };

  return (
    <div className="space-y-4 max-w-sm mx-auto">
      {/* Contenedor del Input Fluido */}
      <div className="relative flex items-center justify-center rounded-2xl border-2 border-[#1B7E85]/40 bg-card/60 backdrop-blur-md p-4 transition-all focus-within:border-[#2EC486] focus-within:ring-4 focus-within:ring-[#2EC486]/20 shadow-inner">
        <span className="shrink-0 text-xl sm:text-2xl font-black text-[#1B7E85] mr-2 select-none">
          {currencySymbol}
        </span>

        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          value={value}
          onChange={handleChange}
          disabled={disabled}
          placeholder="0.00"
          autoComplete="off"
          className={`w-full bg-transparent text-center font-black text-foreground placeholder:text-muted-foreground/30 focus:outline-none tracking-tight transition-all ${fontSizeClass}`}
        />
      </div>

      {/* Chips de Montos Rápidos (Presets) con física de resorte */}
      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        {PRESET_AMOUNTS.map((preset) => {
          const isSelected = value === preset.value;
          return (
            <motion.button
              key={preset.value}
              type="button"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => handleSelectPreset(preset.value)}
              className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer border ${
                isSelected
                  ? "bg-[#2EC486] text-[#0D1B2A] border-[#2EC486] shadow-md shadow-[#2EC486]/25"
                  : "bg-white/5 text-foreground/80 hover:text-foreground border-white/10 hover:border-white/20 hover:bg-white/10"
              }`}
            >
              {preset.label === "Empezar en 0" ? preset.label : `${currencySymbol} ${preset.label}`}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
