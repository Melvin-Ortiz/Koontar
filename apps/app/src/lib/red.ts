import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { Platform } from 'react-native';

import { tipoError } from '@koontar/core';

/**
 * Avisa cuando la red va o vuelve. En la web se escuchan también los eventos del navegador:
 * NetInfo solo mira el tipo de conexión, que no siempre cambia al volver la red.
 */
export function alCambiarRed(avisar: (conectado: boolean) => void): () => void {
  const quitar = NetInfo.addEventListener((s) => avisar(s.isConnected !== false));
  if (Platform.OS !== 'web' || typeof window === 'undefined') return quitar;
  const cambio = () => avisar(navigator.onLine);
  window.addEventListener('online', cambio);
  window.addEventListener('offline', cambio);
  return () => {
    quitar();
    window.removeEventListener('online', cambio);
    window.removeEventListener('offline', cambio);
  };
}

/** Conecta el estado de la red con TanStack Query: sin red, las consultas esperan. */
export function conectarRed() {
  onlineManager.setEventListener((setOnline) => alCambiarRed(setOnline));
}

/** Solo se reintenta lo pasajero: sin conexión o un fallo del servidor. */
export function debeReintentar(intentos: number, error: unknown): boolean {
  const t = tipoError(error);
  return intentos < 3 && (t === 'sin_conexion' || t === 'servidor');
}

export function esperaReintento(intento: number): number {
  return Math.min(1000 * 2 ** intento, 15_000);
}
