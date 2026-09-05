"use client";

import { useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { SoundEngine } from "@/lib/ui/sound-effects";
import { Haptics } from "@/lib/ui/haptics";

export function AudioToggle() {
  const [muted, setMuted] = useState(() => SoundEngine.isMuted());

  const toggle = () => {
    const next = !muted;
    setMuted(next);
    SoundEngine.setMuted(next);
    if (!next) {
      SoundEngine.playClick();
      Haptics.selection();
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      title={muted ? "Activar efectos sonoros" : "Silenciar efectos sonoros"}
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold text-[#E6EDF3]/70 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 backdrop-blur-md transition-all active:scale-95 cursor-pointer"
    >
      {muted ? (
        <>
          <VolumeX className="size-3.5 text-muted-foreground" />
          <span className="hidden sm:inline">Sonido desactivado</span>
        </>
      ) : (
        <>
          <Volume2 className="size-3.5 text-[#2EC486]" />
          <span className="hidden sm:inline text-[#2EC486]">Sonido activo</span>
        </>
      )}
    </button>
  );
}
