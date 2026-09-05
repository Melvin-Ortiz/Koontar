"use client";

import { useState, useMemo, useId } from "react";
import { Landmark, Search, Check, Building } from "lucide-react";
import { Haptics } from "@/lib/ui/haptics";
import { SoundEngine } from "@/lib/ui/sound-effects";

export interface BancoItem {
  id: string;
  nombre: string;
  nombreCorto?: string;
  tipo: string;
}

interface BancoSelectorProps {
  countryCode: string;
  bancos: BancoItem[];
  value: string | null;
  onChange: (bancoId: string | null, bancoNombre: string) => void;
}

// Colores de acento según la entidad financiera para enriquecer el branding
function getBancoBadgeColor(bancoNombre: string) {
  const norm = bancoNombre.toLowerCase();
  if (norm.includes("popular") || norm.includes("bpd")) {
    return "bg-blue-600/20 text-blue-400 border-blue-500/30";
  }
  if (norm.includes("reservas")) {
    return "bg-amber-600/20 text-amber-300 border-amber-500/30";
  }
  if (norm.includes("bhd")) {
    return "bg-emerald-600/20 text-emerald-400 border-emerald-500/30";
  }
  if (norm.includes("scotia")) {
    return "bg-red-600/20 text-red-400 border-red-500/30";
  }
  if (norm.includes("qik") || norm.includes("neobanco")) {
    return "bg-cyan-600/20 text-cyan-400 border-cyan-500/30";
  }
  if (norm.includes("apap") || norm.includes("asociación")) {
    return "bg-purple-600/20 text-purple-300 border-purple-500/30";
  }
  return "bg-slate-600/20 text-slate-300 border-slate-500/30";
}

export function BancoSelector({ countryCode, bancos, value, onChange }: BancoSelectorProps) {
  const [query, setQuery] = useState("");
  const [otroNombre, setOtroNombre] = useState("");
  const [esOtro, setEsOtro] = useState(false);
  const idBuscador = useId();

  const filtrados = useMemo(() => {
    if (!query.trim()) return bancos;
    const q = query.toLowerCase();
    return bancos.filter(
      (b) =>
        b.nombre.toLowerCase().includes(q) ||
        (b.nombreCorto && b.nombreCorto.toLowerCase().includes(q))
    );
  }, [bancos, query]);

  const handleSelect = (b: BancoItem) => {
    setEsOtro(false);
    onChange(b.id, b.nombre);
    Haptics.selection();
    SoundEngine.playClick();
  };

  const handleSelectOtro = () => {
    setEsOtro(true);
    const nom = otroNombre.trim() || "Otro banco";
    onChange(null, nom);
    Haptics.selection();
    SoundEngine.playClick();
  };

  return (
    <div className="space-y-3">
      <label
        htmlFor={idBuscador}
        className="text-xs font-bold text-foreground flex items-center gap-1.5"
      >
        <Landmark className="size-3.5 text-[#1B7E85]" />
        <span>¿En qué entidad o banco está esta cuenta?</span>
      </label>

      {/* Buscador */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <input
          id={idBuscador}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Buscar banco en ${countryCode}...`}
          className="w-full rounded-xl border border-border bg-card/60 pl-10 pr-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-[#1B7E85] focus:outline-none focus:ring-2 focus:ring-[#1B7E85]/30 transition-all"
        />
      </div>

      {/* Catálogo de bancos */}
      <div className="max-h-44 overflow-y-auto space-y-1 rounded-xl border border-border/50 p-1.5 bg-card/40 custom-scrollbar">
        {filtrados.map((b) => {
          const isSelected = !esOtro && value === b.id;
          const badgeClass = getBancoBadgeColor(b.nombre);
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => handleSelect(b)}
              className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-all cursor-pointer ${
                isSelected
                  ? "bg-[#1B7E85]/20 text-foreground font-bold border border-[#2EC486]/50 shadow-sm"
                  : "text-foreground/80 hover:bg-white/5 hover:text-foreground"
              }`}
            >
              <div className="flex items-center gap-2">
                <span className={`flex size-6 items-center justify-center rounded-md border text-[10px] font-black ${badgeClass}`}>
                  <Building className="size-3" />
                </span>
                <div>
                  <span className="font-semibold">{b.nombre}</span>
                  {b.nombreCorto && b.nombreCorto !== b.nombre && (
                    <span className="text-[10px] text-muted-foreground ml-1.5">
                      ({b.nombreCorto})
                    </span>
                  )}
                </div>
              </div>
              {isSelected && <Check className="size-4 text-[#2EC486] stroke-[3]" />}
            </button>
          );
        })}

        {/* Opción Otro Banco */}
        <button
          type="button"
          onClick={handleSelectOtro}
          className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-all cursor-pointer ${
            esOtro
              ? "bg-[#1B7E85]/20 text-[#2EC486] font-bold border border-[#2EC486]/50 shadow-sm"
              : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="flex size-6 items-center justify-center rounded-md border border-white/10 bg-white/5 text-[10px]">
              +
            </span>
            <span>Otro banco / Cooperativa</span>
          </div>
          {esOtro && <Check className="size-4 text-[#2EC486] stroke-[3]" />}
        </button>
      </div>

      {esOtro && (
        <input
          type="text"
          value={otroNombre}
          onChange={(e) => {
            setOtroNombre(e.target.value);
            onChange(null, e.target.value.trim() || "Otro banco");
          }}
          placeholder="Escribe el nombre de tu banco o cooperativa..."
          autoFocus
          className="w-full rounded-xl border border-border bg-card/60 px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-[#2EC486] focus:outline-none focus:ring-1 focus:ring-[#2EC486] animate-in fade-in-50 duration-200"
        />
      )}
    </div>
  );
}
