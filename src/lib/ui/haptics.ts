/**
 * Web Haptics API Helper
 * Proporciona retroalimentación táctil suave en dispositivos móviles y PWAs compatibles.
 */
export const Haptics = {
  // Vibración ultra-ligera (8ms) para tecleo de números y cambio de opciones
  selection: () => {
    if (typeof window !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(8);
      } catch {
        // Ignorar si el navegador no permite vibración en el contexto actual
      }
    }
  },

  // Pulso doble ligero para éxito al avanzar un paso
  stepSuccess: () => {
    if (typeof window !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate([12, 35, 16]);
      } catch {
        // Ignorar
      }
    }
  },

  // Patrón rítmico de celebración al activar la bóveda
  vaultCelebration: () => {
    if (typeof window !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate([20, 50, 25, 50, 45]);
      } catch {
        // Ignorar
      }
    }
  },
};
