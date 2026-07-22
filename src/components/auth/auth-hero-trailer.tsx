"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import {
  TrendingUp,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  Users,
  CreditCard,
  PieChart,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface SlideData {
  id: string;
  badge: string;
  title: string;
  description: string;
  accentColor: string;
  renderMockup: () => React.ReactNode;
}

export function AuthHeroTrailer() {
  const [activeSlide, setActiveSlide] = useState(0);

  const slides: SlideData[] = [
    {
      id: "salud",
      badge: "Salud Financiera",
      title: "Toma el control absoluto de tu dinero.",
      description:
        "Plataforma inteligente adaptada a la República Dominicana. Presupuestos automáticos 50/30/20 y score en tiempo real.",
      accentColor: "from-blue-500/20 to-indigo-500/20",
      renderMockup: () => (
        <div className="relative rounded-2xl border border-white/10 bg-slate-900/80 p-5 backdrop-blur-xl shadow-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                <TrendingUp className="size-5" />
              </div>
              <div>
                <div className="text-xs font-medium text-slate-400">Score de Salud Financiera</div>
                <div className="text-lg font-bold text-white">88 / 100 — Excelente</div>
              </div>
            </div>
            <span className="rounded-lg bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-400">
              +12 pts este mes
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-xl bg-white/5 p-3 border border-white/5">
              <span className="text-[11px] font-medium text-slate-400">Disponible Total</span>
              <div className="text-base font-bold text-white mt-0.5">RD$ 124,500.00</div>
            </div>
            <div className="rounded-xl bg-white/5 p-3 border border-white/5">
              <span className="text-[11px] font-medium text-slate-400">Tasa de Ahorro</span>
              <div className="text-base font-bold text-blue-400 mt-0.5">24.5% del Ingreso</div>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: "san",
      badge: "SAN Dominicano",
      title: "Administra tus rondas de SAN sin enredos.",
      description:
        "Controla tus turnos, cuotas cobradas y acumuladas con el tratamiento contable correcto para no inflar tus gastos de dinero.",
      accentColor: "from-purple-500/20 to-pink-500/20",
      renderMockup: () => (
        <div className="relative rounded-2xl border border-white/10 bg-slate-900/80 p-5 backdrop-blur-xl shadow-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-purple-500/20 text-purple-400 border border-purple-500/30">
                <Users className="size-5" />
              </div>
              <div>
                <div className="text-xs font-medium text-slate-400">SAN Familiar Quincenal</div>
                <div className="text-lg font-bold text-white">Turno #3 — Pozo RD$ 50,000</div>
              </div>
            </div>
            <span className="rounded-lg bg-purple-500/10 px-2.5 py-1 text-xs font-bold text-purple-400">
              Próximo Cobro
            </span>
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>Cuotas Pagadas (4/10)</span>
              <span className="font-bold text-white">RD$ 20,000 / RD$ 50,000</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div className="h-full bg-gradient-to-r from-purple-500 to-pink-500 w-[40%]" />
            </div>
          </div>
        </div>
      ),
    },
    {
      id: "deudas",
      badge: "Acelerador de Deudas",
      title: "Elimina tus deudas con estrategia matemática.",
      description:
        "Calcula cuotas francesas exactas y elige entre Avalancha o Bola de Nieve para liquidar pasivos ahorrando miles de pesos.",
      accentColor: "from-amber-500/20 to-orange-500/20",
      renderMockup: () => (
        <div className="relative rounded-2xl border border-white/10 bg-slate-900/80 p-5 backdrop-blur-xl shadow-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                <CreditCard className="size-5" />
              </div>
              <div>
                <div className="text-xs font-medium text-slate-400">Estrategia Avalancha</div>
                <div className="text-lg font-bold text-white">Ahorro Est. RD$ 18,400</div>
              </div>
            </div>
            <span className="rounded-lg bg-amber-500/10 px-2.5 py-1 text-xs font-bold text-amber-400">
              -6 Meses
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-xl bg-white/5 p-3 border border-white/5">
              <span className="text-[11px] font-medium text-slate-400">Préstamo Persona</span>
              <div className="text-sm font-bold text-white mt-0.5">TEA 18.5% • RD$ 85,000</div>
            </div>
            <div className="rounded-xl bg-white/5 p-3 border border-white/5">
              <span className="text-[11px] font-medium text-slate-400">Tarjeta de Crédito</span>
              <div className="text-sm font-bold text-amber-400 mt-0.5">TEA 48.0% • Prioridad 1</div>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: "patrimonio",
      badge: "Patrimonio Real",
      title: "Visibilidad total de tu patrimonio real.",
      description:
        "Sin datos inventados ni saldos de mentira. Cierres mensuales auditables con precisión matemática de centavos en Dinero.js.",
      accentColor: "from-emerald-500/20 to-teal-500/20",
      renderMockup: () => (
        <div className="relative rounded-2xl border border-white/10 bg-slate-900/80 p-5 backdrop-blur-xl shadow-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-teal-500/20 text-teal-400 border border-teal-500/30">
                <PieChart className="size-5" />
              </div>
              <div>
                <div className="text-xs font-medium text-slate-400">Patrimonio Neto Real</div>
                <div className="text-lg font-bold text-white">RD$ 845,200.00</div>
              </div>
            </div>
            <span className="rounded-lg bg-teal-500/10 px-2.5 py-1 text-xs font-bold text-teal-400">
              Cierre Mensual OK
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-xl bg-white/5 p-3 border border-white/5">
              <span className="text-[11px] font-medium text-slate-400">Activos Totales</span>
              <div className="text-base font-bold text-emerald-400 mt-0.5">RD$ 1,120,000.00</div>
            </div>
            <div className="rounded-xl bg-white/5 p-3 border border-white/5">
              <span className="text-[11px] font-medium text-slate-400">Pasivos Totales</span>
              <div className="text-base font-bold text-rose-400 mt-0.5">RD$ 274,800.00</div>
            </div>
          </div>
        </div>
      ),
    },
  ];

  // Auto-play trailer cada 5 segundos
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [slides.length]);

  const current = slides[activeSlide];

  return (
    <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-slate-950 p-12 text-white lg:flex">
      {/* Glow & Gradient Background Effects dinámicos */}
      <div
        className={cn(
          "absolute -left-20 -top-20 size-96 rounded-full blur-[130px] transition-all duration-700 bg-gradient-to-br",
          current.accentColor
        )}
      />
      <div className="absolute -bottom-20 -right-20 size-96 rounded-full bg-blue-600/15 blur-[130px]" />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b15_1px,transparent_1px),linear-gradient(to_bottom,#1e293b15_1px,transparent_1px)] bg-[size:4rem_4rem]" />

      {/* Header Branding */}
      <div className="relative z-10 flex items-center justify-between">
        <div className="w-48 sm:w-56">
          <Image
            src="/logo.png"
            alt="Koontar"
            width={320}
            height={100}
            className="h-auto w-full object-contain brightness-125 contrast-125 filter"
            priority
          />
        </div>
        <span className="rounded-full bg-blue-500/10 px-3.5 py-1 text-xs font-semibold text-blue-400 border border-blue-500/20">
          v2.0 Demo Dominicano
        </span>
      </div>

      {/* Center Trailer Content */}
      <div className="relative z-10 my-auto space-y-6 max-w-lg">
        {/* Badge & Navigation Dots */}
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3.5 py-1.5 text-xs font-medium text-blue-300 border border-white/10 backdrop-blur-md">
            <Sparkles className="size-3.5 text-blue-400" />
            <span>{current.badge}</span>
          </div>

          <div className="flex items-center gap-1.5">
            {slides.map((_, idx) => (
              <button
                key={idx}
                onClick={() => setActiveSlide(idx)}
                className={cn(
                  "h-1.5 rounded-full transition-all duration-300",
                  activeSlide === idx ? "w-6 bg-blue-400" : "w-2 bg-white/20 hover:bg-white/40"
                )}
                aria-label={`Ver diapositiva ${idx + 1}`}
              />
            ))}
          </div>
        </div>

        {/* Title & Description with fade effect */}
        <div className="space-y-3 min-h-[140px]">
          <h1 className="text-3xl font-extrabold tracking-tight text-white leading-tight lg:text-4xl transition-all duration-500">
            {current.title}
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed transition-all duration-500">
            {current.description}
          </p>
        </div>

        {/* Dynamic Card Mockup */}
        <div className="transition-all duration-500 transform">
          {current.renderMockup()}
        </div>
      </div>

      {/* Footer Badges */}
      <div className="relative z-10 flex items-center justify-between text-xs text-slate-400 border-t border-white/10 pt-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-emerald-400" />
          <span>Encriptación de grado bancario & RLS activo</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1">
            <CheckCircle2 className="size-3.5 text-blue-400" />
            SAN Dominicano
          </span>
          <span className="flex items-center gap-1">
            <CheckCircle2 className="size-3.5 text-blue-400" />
            Multi-moneda
          </span>
        </div>
      </div>
    </div>
  );
}
