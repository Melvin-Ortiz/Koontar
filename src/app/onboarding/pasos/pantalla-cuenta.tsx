"use client";

import { useEffect, useState } from "react";
import { Banknote, Check, CreditCard, Landmark, Search, Smartphone, Sparkles } from "lucide-react";
import { MilestoneStepper } from "@/components/onboarding/stepper";
import { getBancosPorPais, type BancoItem } from "@/lib/queries/onboarding";

interface PantallaCuentaProps {
  countryCode: string;
  onContinuar: (datos: { accountType: string; accountName: string; bankName: string | null }) => void;
  isSaving: boolean;
}

const TIPOS_CUENTA = [
  { id: "bancaria", label: "Cuenta bancaria", icon: Landmark, desc: "Nómina, ahorros o corriente en banco" },
  { id: "efectivo", label: "Efectivo", icon: Banknote, desc: "Dinero físico en mano o caja" },
  { id: "billetera_digital", label: "Billetera digital", icon: Smartphone, desc: "Tpago, Azul, PayPal, Wise, etc." },
  { id: "tarjeta_prepago", label: "Tarjeta prepago", icon: CreditCard, desc: "Prepaga recargable" },
];

export function PantallaCuenta({
  countryCode,
  onContinuar,
  isSaving,
}: PantallaCuentaProps) {
  const [tipo, setTipo] = useState("bancaria");
  const [nombreCuenta, setNombreCuenta] = useState("Cuenta Principal");
  const [bancos, setBancos] = useState<BancoItem[]>([]);
  const [bancoSeleccionado, setBancoSeleccionado] = useState<string | null>(null);
  const [busquedaBanco, setBusquedaBanco] = useState("");

  useEffect(() => {
    getBancosPorPais(countryCode).then((list) => {
      setBancos(list);
      if (list.length > 0) {
        setBancoSeleccionado(list[0].nombre_corto ?? list[0].nombre);
      }
    });
  }, [countryCode]);

  useEffect(() => {
    if (tipo === "efectivo") {
      setNombreCuenta("Efectivo en mano");
      setBancoSeleccionado(null);
    } else if (tipo === "billetera_digital") {
      setNombreCuenta("Billetera Digital");
      setBancoSeleccionado("Tpago");
    } else if (tipo === "bancaria") {
      setNombreCuenta("Cuenta Principal");
      if (bancos.length > 0 && !bancoSeleccionado) {
        setBancoSeleccionado(bancos[0].nombre_corto ?? bancos[0].nombre);
      }
    }
  }, [tipo, bancos]);

  const bancosFiltrados = bancos.filter((b) =>
    b.nombre.toLowerCase().includes(busquedaBanco.toLowerCase()) ||
    (b.nombre_corto && b.nombre_corto.toLowerCase().includes(busquedaBanco.toLowerCase()))
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombreCuenta.trim()) return;
    onContinuar({
      accountType: tipo,
      accountName: nombreCuenta.trim(),
      bankName: tipo === "bancaria" ? bancoSeleccionado : null,
    });
  };

  return (
    <div className="flex flex-1 flex-col justify-between px-6 py-6 max-w-md mx-auto w-full">
      <MilestoneStepper milestoneActual={2} />

      <div className="flex-1 flex flex-col justify-center space-y-5 my-auto pt-2">
        <div className="space-y-1.5">
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#E6EDF3] tracking-tight">
            ¿Dónde administras la mayor parte de tu dinero?
          </h1>
          <p className="text-xs text-[#E6EDF3]/70">
            Esta será tu primera cuenta registrada para ver tu saldo real.
          </p>
        </div>

        {/* Tipos de cuenta */}
        <div className="grid grid-cols-2 gap-2">
          {TIPOS_CUENTA.map((t) => {
            const Icon = t.icon;
            const es = tipo === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTipo(t.id)}
                className={`flex flex-col items-start p-3 rounded-xl border text-left transition-all ${
                  es
                    ? "bg-[#1B7E85]/25 border-[#2EC486] text-white"
                    : "bg-white/5 border-white/10 text-white/70 hover:bg-white/10"
                }`}
              >
                <Icon className={`size-5 mb-1.5 ${es ? "text-[#2EC486]" : "text-white/40"}`} />
                <p className="text-xs font-bold text-white">{t.label}</p>
                <p className="text-[10px] text-white/50 leading-tight mt-0.5 line-clamp-1">{t.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Si es Bancaria: selector de banco */}
        {tipo === "bancaria" && (
          <div className="space-y-2">
            <label className="text-xs font-bold text-white/90">¿En qué banco?</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-white/40" />
              <input
                type="text"
                value={busquedaBanco}
                onChange={(e) => setBusquedaBanco(e.target.value)}
                placeholder="Buscar banco…"
                className="w-full rounded-lg bg-white/5 border border-white/10 pl-9 pr-3 py-2 text-xs font-semibold text-white placeholder:text-white/30 focus:border-[#1B7E85] focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5 max-h-32 overflow-y-auto pr-1">
              {bancosFiltrados.map((b) => {
                const bNombre = b.nombre_corto ?? b.nombre;
                const es = bancoSeleccionado === bNombre;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBancoSeleccionado(bNombre)}
                    className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold border truncate text-left transition-all ${
                      es
                        ? "bg-[#2EC486]/20 border-[#2EC486] text-white"
                        : "bg-white/5 border-white/10 text-white/70 hover:bg-white/10"
                    }`}
                  >
                    {bNombre}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Nombre personalizado de la cuenta */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-bold text-white/90">Nombre de la cuenta (editable):</label>
            <input
              type="text"
              value={nombreCuenta}
              onChange={(e) => setNombreCuenta(e.target.value)}
              placeholder="Ej. Nómina Popular"
              maxLength={60}
              className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm font-semibold text-white focus:border-[#1B7E85] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={!nombreCuenta.trim() || isSaving}
            className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-[#1B7E85] to-[#2EC486] text-white font-extrabold text-base shadow-lg shadow-[#2EC486]/20 active:scale-[0.98] disabled:opacity-50 transition-all flex items-center justify-center gap-2"
          >
            {isSaving ? (
              <>
                <Sparkles className="size-4 animate-spin" />
                Registrando cuenta…
              </>
            ) : (
              "Continuar"
            )}
          </button>
        </form>
      </div>

      <p className="text-center text-[11px] text-[#E6EDF3]/40">
        Paso 1 de 2 en Tu dinero
      </p>
    </div>
  );
}
