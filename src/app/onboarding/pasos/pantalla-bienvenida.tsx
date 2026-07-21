"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Wordmark } from "@/components/layout/brand";

interface PantallaBienvenidaProps {
  onComenzar: () => void;
}

export function PantallaBienvenida({ onComenzar }: PantallaBienvenidaProps) {
  const [pasoAnim, setPasoAnim] = useState(0);

  useEffect(() => {
    const t1 = setTimeout(() => setPasoAnim(1), 300);
    const t2 = setTimeout(() => setPasoAnim(2), 700);
    const t3 = setTimeout(() => setPasoAnim(3), 1000);
    const t4 = setTimeout(() => setPasoAnim(4), 1200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, []);

  return (
    <div
      onClick={onComenzar}
      className="flex flex-1 flex-col items-center justify-between px-6 py-10 sm:py-16 max-w-md mx-auto w-full cursor-pointer select-none"
    >
      <div className="flex-1 flex flex-col items-center justify-center text-center space-y-8 my-auto">
        {/* Isotipo + Wordmark Koontar */}
        <div
          className={`transition-all duration-500 ease-out transform ${
            pasoAnim >= 1 ? "opacity-100 translate-y-0 scale-100" : "opacity-0 translate-y-4 scale-95"
          }`}
        >
          <Wordmark showTagline={false} className="scale-125 sm:scale-150" />
        </div>

        {/* Mensaje de bienvenida */}
        <div className="space-y-3">
          <h1
            className={`text-2xl sm:text-3xl font-extrabold text-[#E6EDF3] tracking-tight transition-all duration-500 ${
              pasoAnim >= 2 ? "opacity-100 translate-x-0" : "opacity-0 -translate-x-4"
            }`}
          >
            Bienvenido a Koontar.
          </h1>
          <p
            className={`text-sm sm:text-base text-[#E6EDF3]/75 leading-relaxed max-w-xs mx-auto transition-all duration-500 ${
              pasoAnim >= 3 ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
            }`}
          >
            Hoy construiremos tu espacio financiero.<br />
            Nos tomará solo unos minutos.<br />
            Todo lo que configures podrá modificarse después.
          </p>
        </div>
      </div>

      {/* Botón Comenzar & Link Iniciar Sesión */}
      <div
        className={`w-full space-y-4 text-center transition-all duration-500 ${
          pasoAnim >= 4 ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"
        }`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onComenzar();
          }}
          className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-[#1B7E85] to-[#2EC486] text-white font-extrabold text-base shadow-lg shadow-[#2EC486]/20 active:scale-[0.98] transition-transform"
        >
          Comenzar
        </button>

        <div>
          <Link
            href="/login"
            onClick={(e) => e.stopPropagation()}
            className="text-xs font-semibold text-[#E6EDF3]/60 hover:text-white transition-colors"
          >
            Ya tengo cuenta — <span className="underline decoration-[#2EC486]">Iniciar sesión</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
