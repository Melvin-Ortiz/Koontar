"use client";

import { useEffect } from "react";
import { Check, ShieldCheck, ArrowRight } from "lucide-react";
import { motion } from "framer-motion";
import { Stepper } from "@/components/onboarding/stepper";
import { Haptics } from "@/lib/ui/haptics";
import { SoundEngine } from "@/lib/ui/sound-effects";

interface PantallaTransicionProps {
  onFinalizar: () => void;
}

// Generador de partículas de confeti de lujo (oro, esmeralda, teal)
const PARTICLES = Array.from({ length: 36 }).map((_, i) => ({
  id: i,
  x: (Math.random() - 0.5) * 360,
  y: (Math.random() - 0.8) * 320,
  scale: Math.random() * 0.7 + 0.5,
  rotation: Math.random() * 360,
  color:
    i % 3 === 0
      ? "#E5A93C" // Oro
      : i % 3 === 1
      ? "#2EC486" // Esmeralda
      : "#1B7E85", // Teal
  shape: i % 2 === 0 ? "circle" : "rect",
}));

export function PantallaTransicion({ onFinalizar }: PantallaTransicionProps) {
  useEffect(() => {
    // Sonido y háptico de celebración inmediata
    Haptics.vaultCelebration();
    SoundEngine.playVaultChime();

    const timer = setTimeout(() => {
      onFinalizar();
    }, 1800);

    return () => clearTimeout(timer);
  }, [onFinalizar]);

  return (
    <div
      onClick={onFinalizar}
      className="relative flex flex-col items-center justify-center min-h-[440px] text-center space-y-6 cursor-pointer select-none py-6 overflow-hidden"
    >
      <Stepper currentMilestone="listo" />

      {/* Explosión de confeti físico con Framer Motion */}
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden">
        {PARTICLES.map((p) => (
          <motion.div
            key={p.id}
            initial={{ x: 0, y: 0, opacity: 1, scale: 0 }}
            animate={{
              x: p.x,
              y: p.y,
              opacity: 0,
              scale: p.scale,
              rotate: p.rotation,
            }}
            transition={{
              duration: 1.6,
              ease: [0.25, 0.46, 0.45, 0.94],
            }}
            className="absolute"
            style={{
              backgroundColor: p.color,
              width: p.shape === "circle" ? "10px" : "12px",
              height: p.shape === "circle" ? "10px" : "6px",
              borderRadius: p.shape === "circle" ? "50%" : "2px",
            }}
          />
        ))}
      </div>

      {/* Emblema de Bóveda Activada */}
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 350, damping: 25 }}
        className="relative mx-auto flex size-20 items-center justify-center rounded-3xl bg-gradient-to-tr from-[#12355B] via-[#1B7E85] to-[#2EC486] text-white shadow-2xl shadow-[#2EC486]/30 ring-2 ring-[#2EC486]/40"
      >
        <ShieldCheck className="size-10 text-white" />
        <motion.div
          animate={{ scale: [1, 1.4, 1], opacity: [0.3, 0.8, 0.3] }}
          transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -inset-1 rounded-3xl bg-[#2EC486]/30 blur-md -z-10"
        />
      </motion.div>

      <div className="space-y-4 py-1 max-w-xs mx-auto">
        <div className="space-y-2 text-left text-xs text-foreground/90 font-semibold bg-card/60 backdrop-blur-md p-3.5 rounded-2xl border border-white/10 shadow-sm">
          <div className="flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-1 duration-200">
            <span className="flex size-5 items-center justify-center rounded-full bg-[#2EC486] text-[#0D1B2A]">
              <Check className="size-3 stroke-[3]" />
            </span>
            <span>Espacio y bóveda configurados</span>
          </div>

          <div className="flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-1 duration-200 delay-150">
            <span className="flex size-5 items-center justify-center rounded-full bg-[#2EC486] text-[#0D1B2A]">
              <Check className="size-3 stroke-[3]" />
            </span>
            <span>Parámetros regionales y moneda listos</span>
          </div>

          <div className="flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-1 duration-200 delay-300">
            <span className="flex size-5 items-center justify-center rounded-full bg-[#2EC486] text-[#0D1B2A]">
              <Check className="size-3 stroke-[3]" />
            </span>
            <span>Catálogo maestro de categorías sembrado</span>
          </div>

          <div className="flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-1 duration-200 delay-450">
            <span className="flex size-5 items-center justify-center rounded-full bg-[#2EC486] text-[#0D1B2A]">
              <Check className="size-3 stroke-[3]" />
            </span>
            <span>Primera cuenta activa enlazada</span>
          </div>
        </div>

        <div className="space-y-1">
          <h2 className="text-xl font-black text-[#2EC486] tracking-tight">
            Tu espacio financiero está listo.
          </h2>
          <p className="text-xs text-muted-foreground">
            Entrando a tu panel principal...
          </p>
        </div>

        <button
          type="button"
          onClick={onFinalizar}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2EC486] hover:underline pt-2 cursor-pointer"
        >
          <span>Ir directo al Dashboard</span>
          <ArrowRight className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
