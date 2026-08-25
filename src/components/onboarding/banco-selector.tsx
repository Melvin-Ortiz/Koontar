"use client";

import { useState, useMemo, useId } from "react";
import { Landmark, Search, Check } from "lucide-react";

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

/**
 * Selector de Banco filtrado por country_code con autocomplete.
 * Ref: implementation_plan_onboarding_v2.md (Sección 3 — Pantalla 5)
 */
export function BancoSelector({ countryCode, bancos, value, onChange }: BancoSelectorProps) {
  const [query, setQuery] = useState("");
  const [otroNombre, setOtroNombre] = useState("");
  const [esOtro, setEsOtro] = useState(false);
  const idBuscador = useId();

  const filtrados = useMemo(() => {
    if (!query.trim()) return bancos;
    const q = query.toLowerCase();
    return bancos.filter((b) => b.nombre.toLowerCase().includes(q) || (b.nombreCorto && b.nombreCorto.toLowerCase().includes(q)));
  }, [bancos, query]);

  const handleSelect = (b: BancoItem) => {
    setEsOtro(false);
    onChange(b.id, b.nombre);
  };

  const handleSelectOtro = () => {
    setEsOtro(true);
    onChange(null, otroNombre || "Otro banco");
  };

  return (
    <div className="space-y-3">
      {/*
        `htmlFor` y no envolver el input: entre la etiqueta y el campo hay un
        contenedor `relative` con el icono posicionado en absoluto, y meter todo
        eso dentro del <label> cambiaría el contexto de posicionamiento.
      */}
      <label
        htmlFor={idBuscador}
        className="text-xs font-semibold text-foreground flex items-center gap-1.5"
      >
        <Landmark className="size-3.5 text-[#1B7E85]" />
        ¿En qué banco?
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
          className="w-full rounded-xl border border-border bg-card/60 pl-10 pr-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-[#1B7E85] focus:outline-none focus:ring-1 focus:ring-[#1B7E85] transition-all"
        />
      </div>

      {/* Catálogo de bancos */}
      <div className="max-h-40 overflow-y-auto space-y-1 rounded-xl border border-border/50 p-1.5 bg-card/30">
        {filtrados.map((b) => {
          const isSelected = !esOtro && value === b.id;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => handleSelect(b)}
              className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                isSelected
                  ? "bg-[#1B7E85]/20 text-[#2EC486] font-bold border border-[#1B7E85]/40"
                  : "text-foreground hover:bg-white/5"
              }`}
            >
              <span>{b.nombre}</span>
              {isSelected && <Check className="size-4 text-[#2EC486]" />}
            </button>
          );
        })}

        {/* Opción Otro Banco */}
        <button
          type="button"
          onClick={handleSelectOtro}
          className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors ${
            esOtro
              ? "bg-[#1B7E85]/20 text-[#2EC486] font-bold border border-[#1B7E85]/40"
              : "text-muted-foreground hover:bg-white/5"
          }`}
        >
          <span>Otro banco</span>
          {esOtro && <Check className="size-4 text-[#2EC486]" />}
        </button>
      </div>

      {esOtro && (
        <input
          type="text"
          value={otroNombre}
          onChange={(e) => {
            setOtroNombre(e.target.value);
            onChange(null, e.target.value || "Otro banco");
          }}
          placeholder="Nombre del banco..."
          className="w-full rounded-xl border border-border bg-card/60 px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-[#1B7E85] focus:outline-none"
        />
      )}
    </div>
  );
}
