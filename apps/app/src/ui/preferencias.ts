// Preferencias del dispositivo: tema, letra de lectura fácil, montos ocultos y hápticos.
// Se guardan aquí al instante y se copian al perfil cuando hay sesión.
import { useSyncExternalStore } from 'react';

import { almacen } from '@/lib/almacen';

export type PreferenciaTema = 'sistema' | 'claro' | 'oscuro';
export type TamanoLetra = 'normal' | 'grande' | 'muy_grande';

/** Cuánto se agranda toda la escala de texto con cada tamaño. */
export const ESCALA_LETRA: Record<TamanoLetra, number> = {
  normal: 1,
  grande: 1.15,
  muy_grande: 1.3,
};
export type Preferencias = {
  tema: PreferenciaTema;
  letraFacil: boolean;
  tamanoLetra: TamanoLetra;
  ocultarMontos: boolean;
  hapticos: boolean;
};

const CLAVE = 'koontar.preferencias.v1';
const INICIAL: Preferencias = {
  tema: 'sistema',
  letraFacil: false,
  tamanoLetra: 'normal',
  ocultarMontos: false,
  hapticos: true,
};

function leer(): Preferencias {
  try {
    const raw = almacen.getItem(CLAVE);
    return raw ? { ...INICIAL, ...(JSON.parse(raw) as Partial<Preferencias>) } : INICIAL;
  } catch {
    return INICIAL;
  }
}

let actual = leer();
const oyentes = new Set<() => void>();

export function preferencias(): Preferencias {
  return actual;
}

export function cambiarPreferencias(cambio: Partial<Preferencias>) {
  actual = { ...actual, ...cambio };
  try {
    almacen.setItem(CLAVE, JSON.stringify(actual));
  } catch {
    // Sin almacenamiento (modo privado): la preferencia dura la sesión.
  }
  oyentes.forEach((o) => o());
}

export function usePreferencias(): Preferencias {
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => actual,
    () => actual,
  );
}

export function resolverEsquema(
  p: PreferenciaTema,
  sistema: string | null | undefined,
): 'claro' | 'oscuro' {
  if (p === 'claro' || p === 'oscuro') return p;
  return sistema === 'dark' ? 'oscuro' : 'claro';
}
