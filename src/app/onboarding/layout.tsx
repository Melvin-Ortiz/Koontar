import { AmbientGlowBackground } from "@/components/onboarding/ambient-glow-background";
import { AudioToggle } from "@/components/onboarding/audio-toggle";
import Image from "next/image";

export const metadata = {
  title: "Bienvenido a Koontar — Onboarding",
  description: "Configura tu espacio financiero personal con la máxima precisión y seguridad.",
};

export default function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AmbientGlowBackground>
      {/* Barra superior flotante minimalista */}
      <header className="w-full max-w-5xl mx-auto px-6 py-4 flex items-center justify-between z-20">
        <div className="flex items-center gap-2.5">
          <div className="relative size-7 overflow-hidden rounded-lg bg-gradient-to-tr from-[#12355B] to-[#1B7E85] p-1 shadow-md shadow-[#1B7E85]/20 ring-1 ring-white/10">
            <Image
              src="/logo.webp"
              alt="Koontar"
              width={28}
              height={28}
              className="object-contain"
              priority
            />
          </div>
          <span className="text-sm font-black tracking-wider uppercase text-white/90">
            Koontar
          </span>
        </div>

        <div className="flex items-center gap-3">
          <AudioToggle />
        </div>
      </header>

      {/* Contenido del wizard */}
      <main className="flex-1 flex flex-col justify-center py-2 sm:py-6 z-10">
        {children}
      </main>

      {/* Pie de página ultra-discreto con indicador de seguridad */}
      <footer className="w-full text-center py-3 text-[11px] text-[#E6EDF3]/40 tracking-wider">
        <span>Koontar Vault · Cifrado bancario seguro</span>
      </footer>
    </AmbientGlowBackground>
  );
}
