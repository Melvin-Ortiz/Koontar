"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  TrendingUp,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  Users,
  CreditCard,
  PieChart,
  Layers,
  ArrowUpRight,
  Lock,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface SlideData {
  id: string;
  badge: string;
  title: string;
  description: string;
  accentGradient: string;
  glowColor: string;
  renderMockup: () => React.ReactNode;
}

export function AuthHeroTrailer() {
  const [activeSlide, setActiveSlide] = useState(0);

  const slides: SlideData[] = [
    {
      id: "salud",
      badge: "Salud Financiera & 50/30/20",
      title: "Toma el control absoluto de tu dinero.",
      description:
        "Plataforma financiera inteligente diseñada para República Dominicana. Presupuestos 50/30/20 automáticos y score de salud en tiempo real.",
      accentGradient: "from-blue-500/20 via-indigo-500/10 to-transparent",
      glowColor: "bg-blue-600/25",
      renderMockup: () => (
        <div className="relative rounded-2xl border border-white/15 bg-slate-900/80 p-5 backdrop-blur-2xl shadow-2xl space-y-4">
          {/* Header Mockup */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shadow-inner">
                <TrendingUp className="size-5" />
              </div>
              <div>
                <div className="text-xs font-medium text-slate-400">Score de Salud Financiera</div>
                <div className="text-lg font-bold text-white tracking-tight">88 / 100 — Excelente</div>
              </div>
            </div>
            <motion.span
              animate={{ scale: [1, 1.05, 1] }}
              transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
              className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-400 border border-emerald-500/30 shadow-sm"
            >
              +12 pts este mes
            </motion.span>
          </div>

          {/* Desglose Presupuesto 50/30/20 Animado */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
              <span>Presupuesto 50/30/20</span>
              <span className="text-blue-400">RD$ 85,000 / mes</span>
            </div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-950 p-0.5 border border-white/10 gap-1">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: "50%" }}
                transition={{ duration: 0.8, ease: "easeOut" }}
                className="h-full rounded-full bg-blue-500"
                title="Necesidades (50%)"
              />
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: "30%" }}
                transition={{ duration: 0.8, delay: 0.2, ease: "easeOut" }}
                className="h-full rounded-full bg-purple-500"
                title="Deseos (30%)"
              />
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: "20%" }}
                transition={{ duration: 0.8, delay: 0.4, ease: "easeOut" }}
                className="h-full rounded-full bg-emerald-500"
                title="Ahorro (20%)"
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
              <span className="flex items-center gap-1">
                <span className="size-2 rounded-full bg-blue-500" />
                Necesidades 50%
              </span>
              <span className="flex items-center gap-1">
                <span className="size-2 rounded-full bg-purple-500" />
                Deseos 30%
              </span>
              <span className="flex items-center gap-1">
                <span className="size-2 rounded-full bg-emerald-500" />
                Ahorro 20%
              </span>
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
        "Controla tus turnos, cuotas pagadas y cobros acumulados con el tratamiento contable perfecto para no distorsionar tus gastos.",
      accentGradient: "from-purple-500/20 via-pink-500/10 to-transparent",
      glowColor: "bg-purple-600/25",
      renderMockup: () => (
        <div className="relative rounded-2xl border border-white/15 bg-slate-900/80 p-5 backdrop-blur-2xl shadow-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-purple-500/20 text-purple-400 border border-purple-500/30">
                <Users className="size-5" />
              </div>
              <div>
                <div className="text-xs font-medium text-slate-400">SAN Quincenal de la Familia</div>
                <div className="text-lg font-bold text-white tracking-tight">Turno #3 — Pozo RD$ 50,000</div>
              </div>
            </div>
            <span className="rounded-lg bg-purple-500/15 px-2.5 py-1 text-xs font-bold text-purple-400 border border-purple-500/30">
              Próximo Cobro
            </span>
          </div>

          {/* Avatares / Mapa de Turnos */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>Progreso de Ronda (4/10 Cuotas)</span>
              <span className="font-bold text-white">RD$ 20,000 acumulado</span>
            </div>
            <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-950 border border-white/10">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: "40%" }}
                transition={{ duration: 0.9, ease: "easeOut" }}
                className="h-full rounded-full bg-gradient-to-r from-purple-500 to-pink-500"
              />
            </div>
            <div className="flex items-center gap-2 pt-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <div
                  key={n}
                  className={cn(
                    "flex flex-1 items-center justify-center py-1 rounded-lg text-[11px] font-bold border transition-all",
                    n === 3
                      ? "bg-purple-500 text-white border-purple-400 shadow-md shadow-purple-500/20 scale-105"
                      : n < 3
                      ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30"
                      : "bg-white/5 text-slate-400 border-white/5"
                  )}
                >
                  T{n} {n === 3 ? "★ Tú" : ""}
                </div>
              ))}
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
        "Amortización francesa de alta precisión. Elige entre estrategia Avalancha o Bola de Nieve y ahorra miles de pesos en intereses.",
      accentGradient: "from-amber-500/20 via-orange-500/10 to-transparent",
      glowColor: "bg-amber-600/25",
      renderMockup: () => (
        <div className="relative rounded-2xl border border-white/15 bg-slate-900/80 p-5 backdrop-blur-2xl shadow-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                <CreditCard className="size-5" />
              </div>
              <div>
                <div className="text-xs font-medium text-slate-400">Plan Avalancha de Pago</div>
                <div className="text-lg font-bold text-white tracking-tight">Ahorro Est. RD$ 18,400</div>
              </div>
            </div>
            <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-400 border border-amber-500/30">
              -6 Meses
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-xl bg-white/5 p-3 border border-white/10 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-400">Préstamo Personal</span>
                <span className="text-[10px] text-slate-400">TEA 18%</span>
              </div>
              <div className="text-sm font-bold text-white">RD$ 85,000.00</div>
            </div>
            <div className="rounded-xl bg-amber-500/10 p-3 border border-amber-500/30 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-amber-300">Tarjeta Visa</span>
                <span className="text-[10px] font-bold text-amber-400">Prioridad 1</span>
              </div>
              <div className="text-sm font-bold text-amber-300">TEA 48% • RD$ 24,000</div>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: "patrimonio",
      badge: "Patrimonio & Cierres",
      title: "Visibilidad total de tu patrimonio real.",
      description:
        "Sin datos inventados ni cifras de mentira. Cierres mensuales inmutables con precisión exacta de centavos en Dinero.js.",
      accentGradient: "from-emerald-500/20 via-teal-500/10 to-transparent",
      glowColor: "bg-emerald-600/25",
      renderMockup: () => (
        <div className="relative rounded-2xl border border-white/15 bg-slate-900/80 p-5 backdrop-blur-2xl shadow-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-teal-500/20 text-teal-400 border border-teal-500/30">
                <PieChart className="size-5" />
              </div>
              <div>
                <div className="text-xs font-medium text-slate-400">Patrimonio Neto Real</div>
                <div className="text-lg font-bold text-white tracking-tight">RD$ 845,200.00</div>
              </div>
            </div>
            <span className="rounded-lg bg-teal-500/15 px-2.5 py-1 text-xs font-bold text-teal-400 border border-teal-500/30 flex items-center gap-1">
              <CheckCircle2 className="size-3" />
              Cierre OK
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-xl bg-white/5 p-3 border border-white/10">
              <span className="text-[11px] font-medium text-slate-400">Activos Totales</span>
              <div className="text-base font-bold text-emerald-400 mt-0.5">RD$ 1,120,000</div>
            </div>
            <div className="rounded-xl bg-white/5 p-3 border border-white/10">
              <span className="text-[11px] font-medium text-slate-400">Pasivos Totales</span>
              <div className="text-base font-bold text-rose-400 mt-0.5">RD$ 274,800</div>
            </div>
          </div>
        </div>
      ),
    },
  ];

  // Auto-play continuo de diapositivas cada 6 segundos
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [slides.length]);

  const current = slides[activeSlide];

  return (
    <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-slate-950 p-12 text-white lg:flex select-none">
      {/* Glow & Gradient Background Effects animados */}
      <motion.div
        key={current.id + "-glow"}
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.2, ease: "easeOut" }}
        className={cn(
          "absolute -left-24 -top-24 size-[420px] rounded-full blur-[140px] transition-all duration-1000",
          current.glowColor
        )}
      />
      <div className="absolute -bottom-24 -right-24 size-[420px] rounded-full bg-indigo-600/15 blur-[140px]" />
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

        {/* Etiqueta Solicitada: v1.0 Demo */}
        <span className="rounded-full bg-blue-500/10 px-3.5 py-1 text-xs font-semibold text-blue-400 border border-blue-500/20 backdrop-blur-md shadow-sm">
          v1.0 Demo
        </span>
      </div>

      {/* Center Trailer Content con Framer Motion */}
      <div className="relative z-10 my-auto space-y-7 max-w-lg">
        {/* Navigation Bar & Indicators */}
        <div className="flex items-center justify-between">
          <AnimatePresence mode="wait">
            <motion.div
              key={current.id + "-badge"}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.4 }}
              className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-blue-300 border border-white/10 backdrop-blur-md"
            >
              <Sparkles className="size-3.5 text-blue-400" />
              <span>{current.badge}</span>
            </motion.div>
          </AnimatePresence>

          {/* Dots Interactivos de Navegación */}
          <div className="flex items-center gap-2">
            {slides.map((_, idx) => (
              <button
                key={idx}
                onClick={() => setActiveSlide(idx)}
                className={cn(
                  "h-1.5 rounded-full transition-all duration-500 focus:outline-none",
                  activeSlide === idx ? "w-7 bg-blue-400" : "w-2 bg-white/20 hover:bg-white/40"
                )}
                aria-label={`Ver slide ${idx + 1}`}
              />
            ))}
          </div>
        </div>

        {/* Title & Description Escalados */}
        <div className="min-h-[130px] space-y-3">
          <AnimatePresence mode="wait">
            <motion.div
              key={current.id + "-content"}
              initial={{ opacity: 0, y: 15, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -15, scale: 0.98 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-3"
            >
              <h1 className="text-3xl font-extrabold tracking-tight text-white leading-tight lg:text-4xl">
                {current.title}
              </h1>
              <p className="text-sm text-slate-300/90 leading-relaxed font-normal">
                {current.description}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Dynamic Card Mockup con animación de elevación */}
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id + "-mockup"}
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.96 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          >
            {current.renderMockup()}
          </motion.div>
        </AnimatePresence>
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
