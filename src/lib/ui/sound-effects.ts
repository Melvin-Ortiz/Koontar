/**
 * Web Audio API Synthetic Sound Engine
 * Genera micro-sonidos limpios y de alta fidelidad directamente por síntesis digital.
 * Cero descargas de archivos MP3, cero latencia de red.
 */

const STORAGE_KEY = "koontar_onboarding_audio_muted";

/**
 * El AudioContext, uno solo y compartido.
 *
 * ── Por qué no uno por sonido ────────────────────────────────────────────
 *
 * La primera versión hacía `new AudioContext()` dentro de cada función de
 * sonido y no lo cerraba nunca. Los navegadores limitan cuántos contextos de
 * audio puede tener una página a la vez —Chrome permite unos seis— y a partir
 * de ahí el constructor LANZA. Como cada función envuelve todo en un `catch`
 * vacío, el resultado no era un error visible: era que el sonido dejaba de
 * funcionar después de media docena de clics, en silencio, y solo en las
 * sesiones largas. En un onboarding de siete pantallas con sonido en cada
 * selección, eso se alcanza antes de terminar.
 *
 * Además cada contexto reserva un hilo de audio del sistema hasta que el
 * recolector de basura lo libera, cosa que puede tardar.
 *
 * Uno compartido y perezoso: se crea con el primer sonido —cuando ya hubo un
 * gesto del usuario, que es lo que exige la política de autoplay— y se reutiliza.
 */
let contextoCompartido: AudioContext | null = null;

function obtenerContexto(): AudioContext | null {
  if (typeof window === "undefined") return null;

  try {
    if (!contextoCompartido) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      contextoCompartido = new AudioCtx();
    }

    // Tras un cambio de pestaña el contexto queda suspendido; reanudarlo es
    // barato y sin él los sonidos se pierden sin avisar.
    if (contextoCompartido.state === "suspended") {
      void contextoCompartido.resume();
    }

    return contextoCompartido;
  } catch {
    // Sin gesto de usuario todavía, o audio no disponible. No es un error.
    return null;
  }
}

export const SoundEngine = {
  isMuted: (): boolean => {
    if (typeof window === "undefined") return true;
    try {
      return localStorage.getItem(STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  },

  setMuted: (muted: boolean) => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(STORAGE_KEY, muted ? "true" : "false");
    } catch {
      // Ignorar si localStorage no está disponible
    }
  },

  /**
   * Clic cristalino suave al presionar botones o seleccionar opciones
   */
  playClick: () => {
    if (SoundEngine.isMuted() || typeof window === "undefined") return;
    try {
      const ctx = obtenerContexto();
      if (!ctx) return;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(780, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + 0.04);

      gain.gain.setValueAtTime(0.045, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.04);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.045);
    } catch {
      // Audio no permitido sin gesto de usuario
    }
  },

  /**
   * Tono suave de confirmación al completar un paso
   */
  playStepSuccess: () => {
    if (SoundEngine.isMuted() || typeof window === "undefined") return;
    try {
      const ctx = obtenerContexto();
      if (!ctx) return;

      const freqs = [523.25, 659.25]; // C5 -> E5
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.05);

        gain.gain.setValueAtTime(0.04, ctx.currentTime + idx * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + idx * 0.05 + 0.12);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(ctx.currentTime + idx * 0.05);
        osc.stop(ctx.currentTime + idx * 0.05 + 0.13);
      });
    } catch {
      // Ignorar
    }
  },

  /**
   * Acorde armónico de activación de bóveda (Pantalla 7)
   */
  playVaultChime: () => {
    if (SoundEngine.isMuted() || typeof window === "undefined") return;
    try {
      const ctx = obtenerContexto();
      if (!ctx) return;

      // Acorde armónico Mayor afinado a 432 Hz de base (A4=432Hz -> C5~513Hz, E5~648Hz, G5~768Hz, C6~1027Hz)
      const chord = [513.74, 647.27, 769.74, 1027.47];
      chord.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, ctx.currentTime);

        const startTime = ctx.currentTime + idx * 0.06;
        gain.gain.setValueAtTime(0.055, startTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.9);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(startTime);
        osc.stop(startTime + 0.95);
      });
    } catch {
      // Ignorar
    }
  },
};
