"use client";

import { motion } from "framer-motion";

export function AmbientGlowBackground({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-dvh w-full overflow-hidden bg-[#0D1B2A] text-[#E6EDF3] selection:bg-[#2EC486] selection:text-[#0D1B2A] flex flex-col justify-between">
      {/* Orbes de luz ambiental dinámicos */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
        {/* Orbe Esmeralda (Noroeste) */}
        <motion.div
          animate={{
            x: ["-10%", "15%", "-10%"],
            y: ["-5%", "20%", "-5%"],
            scale: [1, 1.25, 1],
          }}
          transition={{
            duration: 18,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          className="absolute -top-32 -left-32 size-[420px] rounded-full bg-[#2EC486]/15 blur-[120px]"
        />

        {/* Orbe Teal Profundo (Sureste) */}
        <motion.div
          animate={{
            x: ["10%", "-15%", "10%"],
            y: ["10%", "-20%", "10%"],
            scale: [1.1, 0.9, 1.1],
          }}
          transition={{
            duration: 22,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          className="absolute -bottom-40 -right-40 size-[500px] rounded-full bg-[#1B7E85]/20 blur-[140px]"
        />

        {/* Orbe Azul Central Suave */}
        <motion.div
          animate={{
            opacity: [0.12, 0.22, 0.12],
          }}
          transition={{
            duration: 12,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 size-[360px] rounded-full bg-[#12355B]/30 blur-[100px]"
        />

        {/* Sutil cuadrícula técnica de fondo (Vault Grid) */}
        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage: `radial-gradient(circle at 1px 1px, rgba(255, 255, 255, 0.4) 1px, transparent 0)`,
            backgroundSize: "32px 32px",
          }}
        />
      </div>

      {/* Contenido principal elevado */}
      <div className="relative z-10 flex flex-col flex-1">
        {children}
      </div>
    </div>
  );
}
