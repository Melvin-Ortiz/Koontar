"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Sparkles, ShieldCheck, Zap, Lock } from "lucide-react";
import { motion } from "framer-motion";
import { Haptics } from "@/lib/ui/haptics";
import { SoundEngine } from "@/lib/ui/sound-effects";

interface PantallaBienvenidaProps {
  onSiguiente: () => void;
}

export function PantallaBienvenida({ onSiguiente }: PantallaBienvenidaProps) {
  const handleClick = () => {
    Haptics.stepSuccess();
    SoundEngine.playStepSuccess();
    onSiguiente();
  };

  return (
    <div className="flex flex-col items-center justify-between min-h-[480px] py-4 text-center max-w-lg mx-auto">
      {/* Brand Header con efecto de resplandor */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="space-y-4 pt-2"
      >
        <div className="relative mx-auto flex size-20 items-center justify-center rounded-3xl bg-gradient-to-tr from-[#12355B] via-[#1B7E85] to-[#2EC486] text-white shadow-xl shadow-[#1B7E85]/25 ring-1 ring-white/20 p-2">
          <Image
            src="/logo.webp"
            alt="Koontar"
            width={48}
            height={48}
            className="object-contain drop-shadow-md"
            priority
          />
          <div className="absolute -inset-0.5 rounded-3xl bg-[#2EC486]/20 blur-md -z-10" />
        </div>

        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] font-bold text-[#2EC486] tracking-wider uppercase">
            <Sparkles className="size-3" />
            <span>Sistema Financiero Inteligente</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white drop-shadow-sm">
            Koontar
          </h1>
        </div>
      </motion.div>

      {/* Copy definitivo */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.15, ease: "easeOut" }}
        className="space-y-3 px-4"
      >
        <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
          Bienvenido a tu nueva bóveda patrimonial.
        </h2>
        <p className="text-sm text-[#E6EDF3]/80 leading-relaxed font-medium max-w-sm mx-auto">
          Construiremos tu espacio financiero en menos de dos minutos. Todo lo que configures hoy podrá modificarse en cualquier momento.
        </p>

        {/* Micro-Badges de Confianza Bancaria */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <div className="flex items-center gap-1 text-[11px] font-semibold text-[#E6EDF3]/70 bg-white/5 border border-white/10 px-2.5 py-1 rounded-full">
            <ShieldCheck className="size-3 text-[#2EC486]" />
            <span>Privacidad Absoluta</span>
          </div>
          <div className="flex items-center gap-1 text-[11px] font-semibold text-[#E6EDF3]/70 bg-white/5 border border-white/10 px-2.5 py-1 rounded-full">
            <Zap className="size-3 text-amber-400" />
            <span>Setup en 60s</span>
          </div>
          <div className="flex items-center gap-1 text-[11px] font-semibold text-[#E6EDF3]/70 bg-white/5 border border-white/10 px-2.5 py-1 rounded-full">
            <Lock className="size-3 text-blue-400" />
            <span>Cifrado de Alto Nivel</span>
          </div>
        </div>
      </motion.div>

      {/* Botones de acción con botón Shimmer */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.28, ease: "easeOut" }}
        className="w-full space-y-3 pt-6 px-4"
      >
        <motion.button
          type="button"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={handleClick}
          className="relative overflow-hidden w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#1B7E85] via-[#2EC486] to-[#1B7E85] bg-[length:200%_auto] hover:bg-right py-4 px-6 text-sm font-black text-white shadow-lg shadow-[#2EC486]/20 transition-all cursor-pointer group"
        >
          {/* Luz deslizante en hover */}
          <span className="relative z-10">Comenzar experiencia</span>
          <ArrowRight className="relative z-10 size-4 transition-transform group-hover:translate-x-1" />
        </motion.button>

        <div className="text-center pt-1">
          <Link
            href="/login"
            className="text-xs text-[#E6EDF3]/60 hover:text-[#2EC486] transition-colors"
          >
            Ya tengo cuenta — Iniciar sesión
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
