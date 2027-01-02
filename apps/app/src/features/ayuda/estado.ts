// Lo que esta persona ya vio de la guía, en este equipo: la bienvenida, el consejo de cada
// pantalla y si escondió los primeros pasos. No es un dato de sus finanzas, así que no viaja.
import { useSyncExternalStore } from 'react';

import { almacen } from '@/lib/almacen';

export type EstadoGuia = {
  /** Vio "Cómo funciona" al terminar el registro. */
  bienvenida?: boolean;
  /** Escondió la lista de primeros pasos. */
  sinPasos?: boolean;
  /** Pantallas cuyo consejo ya leyó. */
  consejos?: string[];
  /** Pasos que dio por hechos sin hacerlos. */
  saltados?: string[];
  /** Lo que dejó para después en «A tu medida», y desde cuándo descansa. */
  medida?: { veces: number; cuando: number; dejadas: string[] };
  /** Última versión cuyas novedades abrió. */
  novedades?: string;
};

const CLAVE = 'koontar.guia.v1';
type Todos = Record<string, EstadoGuia>;
let todos: Todos = leer();
const VACIO: EstadoGuia = {};
const oyentes = new Set<() => void>();

// Otra pestaña quitó un consejo o las novedades: aquí tampoco salen.
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function')
  window.addEventListener('storage', (e) => {
    if (e.key !== CLAVE) return;
    todos = leer();
    oyentes.forEach((o) => o());
  });

function leer(): Todos {
  try {
    return (JSON.parse(almacen.getItem(CLAVE) ?? '{}') as Todos) ?? {};
  } catch {
    return {};
  }
}

export function cambiarGuia(espacio: string, c: Partial<EstadoGuia>) {
  todos = { ...todos, [espacio]: { ...todos[espacio], ...c } };
  try {
    almacen.setItem(CLAVE, JSON.stringify(todos));
  } catch {
    // Sin almacenamiento, dura lo que dure la sesión.
  }
  oyentes.forEach((o) => o());
}

export function useGuia(espacio: string): EstadoGuia {
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => todos[espacio] ?? VACIO,
    () => VACIO,
  );
}
