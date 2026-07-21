"use client";

import { useState } from "react";
import { Check, Globe, Search, Sparkles } from "lucide-react";
import { MilestoneStepper } from "@/components/onboarding/stepper";

export interface PaisItem {
  code: string;
  nombre: string;
  flag: string;
  monedaCode: string;
  monedaSimbolo: string;
  formatoEjemplo: string;
  bancosEjemplo: string;
  timezone: string;
}

const PAISES: PaisItem[] = [
  {
    code: "DO",
    nombre: "República Dominicana",
    flag: "🇩🇴",
    monedaCode: "DOP",
    monedaSimbolo: "RD$",
    formatoEjemplo: "RD$1,500.00",
    bancosEjemplo: "Popular, Banreservas, BHD, Scotiabank, APAP...",
    timezone: "AST (UTC-4)",
  },
  {
    code: "US",
    nombre: "Estados Unidos",
    flag: "🇺🇸",
    monedaCode: "USD",
    monedaSimbolo: "$",
    formatoEjemplo: "$1,500.00",
    bancosEjemplo: "Chase, Bank of America, Wells Fargo, Citi...",
    timezone: "EST / PST",
  },
  {
    code: "ES",
    nombre: "España",
    flag: "🇪🇸",
    monedaCode: "EUR",
    monedaSimbolo: "€",
    formatoEjemplo: "1.500,00 €",
    bancosEjemplo: "BBVA, Santander, CaixaBank...",
    timezone: "CET (UTC+1)",
  },
  {
    code: "PR",
    nombre: "Puerto Rico",
    flag: "🇵🇷",
    monedaCode: "USD",
    monedaSimbolo: "$",
    formatoEjemplo: "$1,500.00",
    bancosEjemplo: "Banco Popular PR, FirstBank...",
    timezone: "AST (UTC-4)",
  },
];

interface PantallaPaisProps {
  paisInicial: string;
  onContinuar: (pais: PaisItem) => void;
  isSaving: boolean;
}

export function PantallaPais({
  paisInicial,
  onContinuar,
  isSaving,
}: PantallaPaisProps) {
  const [seleccionado, setSeleccionado] = useState<PaisItem>(
    PAISES.find((p) => p.code === paisInicial) ?? PAISES[0]
  );
  const [busqueda, setBusqueda] = useState("");

  const paisesFiltrados = PAISES.filter((p) =>
    p.nombre.toLowerCase().includes(busqueda.toLowerCase())
  );

  return (
    <div className="flex flex-1 flex-col justify-between px-6 py-6 max-w-md mx-auto w-full">
      <MilestoneStepper milestoneActual={1} />

      <div className="flex-1 flex flex-col justify-center space-y-5 my-auto pt-2">
        <div className="space-y-1.5">
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#E6EDF3] tracking-tight">
            ¿En qué país administras normalmente tu dinero?
          </h1>
          <p className="text-xs text-[#E6EDF3]/70">
            Esto configurará automáticamente el formato de moneda y bancos locales.
          </p>
        </div>

        {/* Buscador de país */}
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-white/40" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar país…"
            className="w-full rounded-xl bg-white/5 border border-white/10 pl-10 pr-4 py-2.5 text-sm font-semibold text-white placeholder:text-white/30 focus:border-[#1B7E85] focus:outline-none transition-all"
          />
        </div>

        {/* Lista de países */}
        <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto pr-1">
          {paisesFiltrados.map((p) => {
            const es = seleccionado.code === p.code;
            return (
              <button
                key={p.code}
                type="button"
                onClick={() => setSeleccionado(p)}
                className={`flex items-center justify-between p-3 rounded-xl border text-left transition-all ${
                  es
                    ? "bg-[#1B7E85]/20 border-[#2EC486] text-white"
                    : "bg-white/5 border-white/10 text-[#E6EDF3]/80 hover:bg-white/10"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-xl">{p.flag}</span>
                  <div>
                    <p className="text-xs font-bold">{p.nombre}</p>
                    <p className="text-[10px] text-white/50">{p.monedaCode} ({p.monedaSimbolo})</p>
                  </div>
                </div>
                {es && (
                  <span className="flex size-5 items-center justify-center rounded-full bg-[#2EC486] text-white">
                    <Check className="size-3 stroke-[3]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Cuadro de Transparencia de Configuración Regional */}
        <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 space-y-2 text-xs">
          <p className="font-bold text-[#2EC486] flex items-center gap-1.5 text-[11px]">
            <Globe className="size-3.5" />
            Configuración regional automática:
          </p>
          <ul className="space-y-1 text-[11px] text-[#E6EDF3]/80">
            <li className="flex items-center gap-1.5">
              <span className="text-[#2EC486]">✓</span> Moneda principal: <strong>{seleccionado.monedaCode} ({seleccionado.monedaSimbolo})</strong>
            </li>
            <li className="flex items-center gap-1.5">
              <span className="text-[#2EC486]">✓</span> Formato regional: <code>{seleccionado.formatoEjemplo}</code>
            </li>
            <li className="flex items-center gap-1.5">
              <span className="text-[#2EC486]">✓</span> Zona horaria: {seleccionado.timezone}
            </li>
            <li className="flex items-center gap-1.5">
              <span className="text-[#2EC486]">✓</span> Catálogo de bancos: {seleccionado.bancosEjemplo}
            </li>
          </ul>
          <p className="text-[10px] text-white/40 pt-0.5">
            Todo puede modificarse después en Configuración.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onContinuar(seleccionado)}
          disabled={isSaving}
          className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-[#1B7E85] to-[#2EC486] text-white font-extrabold text-base shadow-lg shadow-[#2EC486]/20 active:scale-[0.98] disabled:opacity-50 transition-all flex items-center justify-center gap-2"
        >
          {isSaving ? (
            <>
              <Sparkles className="size-4 animate-spin" />
              Guardando configuración…
            </>
          ) : (
            "Continuar"
          )}
        </button>
      </div>

      <p className="text-center text-[11px] text-[#E6EDF3]/40">
        Paso 2 de 3 en Crear espacio
      </p>
    </div>
  );
}
