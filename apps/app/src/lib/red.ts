import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';

import { tipoError } from '@koontar/core';

/** Conecta el estado de la red con TanStack Query: sin red, las consultas esperan. */
export function conectarRed() {
  onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((s) => setOnline(s.isConnected !== false)),
  );
}

/** Solo se reintenta lo pasajero: sin conexión o un fallo del servidor. */
export function debeReintentar(intentos: number, error: unknown): boolean {
  const t = tipoError(error);
  return intentos < 3 && (t === 'sin_conexion' || t === 'servidor');
}

export function esperaReintento(intento: number): number {
  return Math.min(1000 * 2 ** intento, 15_000);
}
