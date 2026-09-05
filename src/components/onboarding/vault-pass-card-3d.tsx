"use client";

import { motion, useMotionValue, useTransform, useSpring } from "framer-motion";
import { Sparkles, ShieldCheck, Cpu } from "lucide-react";

export interface VaultPassProps {
  nombreEspacio: string;
  paisNombre: string;
  paisFlag: string;
  monedaSimbolo: string;
  monedaCodigo: string;
  nombreCuenta: string;
  tipoCuenta: string;
  saldo: string;
  saldoOmitido?: boolean;
  bancoNombre?: string;
  className?: string;
}

export function VaultPassCard3D({
  nombreEspacio,
  paisNombre,
  paisFlag,
  monedaSimbolo,
  monedaCodigo,
  nombreCuenta,
  tipoCuenta,
  saldo,
  saldoOmitido = false,
  bancoNombre,
  className = "",
}: VaultPassProps) {
  // Valores de movimiento para el efecto 3D
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const mouseXSpring = useSpring(x, { stiffness: 300, damping: 28 });
  const mouseYSpring = useSpring(y, { stiffness: 300, damping: 28 });

  const rotateX = useTransform(mouseYSpring, [-0.5, 0.5], ["12deg", "-12deg"]);
  const rotateY = useTransform(mouseXSpring, [-0.5, 0.5], ["-12deg", "12deg"]);
  const glareX = useTransform(mouseXSpring, [-0.5, 0.5], ["0%", "100%"]);
  const glareY = useTransform(mouseYSpring, [-0.5, 0.5], ["0%", "100%"]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    x.set(mouseX / width - 0.5);
    y.set(mouseY / height - 0.5);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  // Formato visual del saldo
  const displaySaldo = saldoOmitido
    ? "---"
    : !saldo || saldo === "0"
    ? "0.00"
    : isNaN(Number(saldo))
    ? saldo
    : Number(saldo).toLocaleString("es-DO", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

  return (
    <div style={{ perspective: 1200 }} className={`w-full flex justify-center select-none ${className}`}>
      <motion.div
        style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="relative w-full max-w-[370px] aspect-[1.586/1] rounded-2xl p-5 overflow-hidden shadow-2xl transition-shadow duration-300 border border-white/20 bg-gradient-to-br from-[#12355B]/90 via-[#0D1B2A]/95 to-[#1B7E85]/80 backdrop-blur-xl group"
      >
        {/* Reflejo metálico especular reactivo */}
        <motion.div
          style={{
            background: `radial-gradient(circle at ${glareX} ${glareY}, rgba(255,255,255,0.22) 0%, transparent 65%)`,
          }}
          className="absolute inset-0 pointer-events-none rounded-2xl z-20"
        />

        {/* Patrón de seguridad biométrica de fondo */}
        <div className="absolute inset-0 opacity-[0.06] bg-[radial-gradient(#2EC486_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />

        {/* Contenido tridimensional frontal */}
        <div
          style={{ transform: "translateZ(32px)" }}
          className="relative z-10 flex flex-col justify-between h-full text-white"
        >
          {/* Header de la tarjeta */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-white/10 backdrop-blur-md border border-white/15 shadow-sm">
                <Sparkles className="size-3.5 text-[#2EC486]" />
              </span>
              <div className="flex flex-col">
                <span className="text-[10px] font-black tracking-widest uppercase text-white/90 leading-none">
                  KOONTAR VAULT
                </span>
                <span className="text-[8px] font-semibold text-white/50 tracking-wider">
                  FINANCIAL PASS
                </span>
              </div>
            </div>

            {/* Chip NFC y País */}
            <div className="flex items-center gap-1.5">
              <Cpu className="size-4 text-amber-300/80 stroke-[1.5]" />
              <div className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-white/10 backdrop-blur-md border border-white/10 font-bold">
                <span>{paisFlag || "🌐"}</span>
                <span className="text-white/80">{monedaCodigo || "DOP"}</span>
              </div>
            </div>
          </div>

          {/* Cuerpo: Nombre de cuenta y espacio grabado */}
          <div className="space-y-0.5 my-auto py-1">
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-white/60 uppercase tracking-wider">
              <span>{bancoNombre || (tipoCuenta === "efectivo" ? "Efectivo" : tipoCuenta === "billetera_digital" ? "Billetera" : "Cuenta Principal")}</span>
              <span>·</span>
              <span className="text-[#2EC486] font-semibold">{nombreCuenta || "Principal"}</span>
            </div>
            <div className="text-lg sm:text-xl font-black text-white tracking-tight truncate drop-shadow-sm">
              {nombreEspacio || "Mis Finanzas Personales"}
            </div>
            <div className="text-[10px] text-white/50 font-medium truncate">
              {paisNombre || "República Dominicana"}
            </div>
          </div>

          {/* Footer: Saldo inicial y estado activo */}
          <div className="flex items-end justify-between border-t border-white/10 pt-2.5">
            <div>
              <div className="text-[9px] uppercase font-bold text-white/50 tracking-wider">
                Saldo de Partida
              </div>
              <div className="text-base sm:text-lg font-black text-[#2EC486] tracking-tight">
                <span className="text-xs text-[#2EC486]/70 mr-1 font-bold">{monedaSimbolo || "RD$"}</span>
                <span>{displaySaldo}</span>
              </div>
            </div>

            <div className="flex items-center gap-1 text-[9px] px-2 py-0.5 rounded-md bg-[#2EC486]/15 border border-[#2EC486]/30 text-[#2EC486] font-bold tracking-wider">
              <ShieldCheck className="size-3" />
              <span>ENLACE SEGURO</span>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
