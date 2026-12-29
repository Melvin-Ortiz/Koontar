// Quién está dentro, para lo que corre fuera de una pantalla (la cola de envíos, lo guardado en
// este equipo). Lo pone la sesión.
import { useSyncExternalStore } from 'react';

let actual: string | null = null;
const oyentes = new Set<() => void>();

export const usuarioActual = () => actual;

export function ponerUsuario(id: string | null) {
  if (id === actual) return;
  actual = id;
  oyentes.forEach((o) => o());
}

export function useUsuarioActual(): string | null {
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    usuarioActual,
    usuarioActual,
  );
}
