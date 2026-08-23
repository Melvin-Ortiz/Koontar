"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

/**
 * Modo Simple / Avanzado (documento maestro 1 y 7.3.4).
 *
 * No son dos interfaces: es una preferencia de densidad sobre los MISMOS datos.
 * Los componentes leen `modo` de este contexto y ajustan qué columnas, cifras y
 * lenguaje muestran. Se persiste en localStorage.
 *
 * La preferencia vive en localStorage, que es un almacén EXTERNO a React, así
 * que se lee con `useSyncExternalStore` en vez de copiarla a estado dentro de
 * un efecto. Además de ser el patrón que React recomienda, arregla un defecto
 * real: con dos pestañas abiertas, cambiar el modo en una no se reflejaba en la
 * otra. Ahora el evento `storage` las mantiene sincronizadas.
 */

export type Modo = "simple" | "avanzado";

interface DensityContextValue {
  modo: Modo;
  setModo: (m: Modo) => void;
  toggle: () => void;
  esAvanzado: boolean;
}

const DensityContext = createContext<DensityContextValue | null>(null);
const STORAGE_KEY = "koontar:modo";

/** El modo con el que renderiza el servidor y arranca la hidratación. */
const MODO_POR_DEFECTO: Modo = "simple";

/**
 * Suscriptores locales. El evento `storage` del navegador solo avisa a las
 * OTRAS pestañas, nunca a la que escribió, así que la pestaña activa necesita
 * su propio canal para volver a renderizar tras un cambio.
 */
const suscriptores = new Set<() => void>();

function notificar() {
  for (const s of suscriptores) s();
}

function suscribirse(alCambiar: () => void) {
  suscriptores.add(alCambiar);
  window.addEventListener("storage", alCambiar);
  return () => {
    suscriptores.delete(alCambiar);
    window.removeEventListener("storage", alCambiar);
  };
}

function leerModo(): Modo {
  try {
    return localStorage.getItem(STORAGE_KEY) === "avanzado" ? "avanzado" : MODO_POR_DEFECTO;
  } catch {
    // Safari en modo privado lanza al tocar localStorage.
    return MODO_POR_DEFECTO;
  }
}

/** En el servidor no hay localStorage: siempre el valor por defecto. */
function leerModoEnServidor(): Modo {
  return MODO_POR_DEFECTO;
}

export function DensityProvider({ children }: { children: ReactNode }) {
  const modo = useSyncExternalStore(suscribirse, leerModo, leerModoEnServidor);

  const setModo = useCallback((m: Modo) => {
    try {
      localStorage.setItem(STORAGE_KEY, m);
    } catch {
      /* modo privado: el cambio vale para esta sesión, no se persiste */
    }
    notificar();
  }, []);

  const toggle = useCallback(() => {
    setModo(leerModo() === "simple" ? "avanzado" : "simple");
  }, [setModo]);

  const valor = useMemo(
    () => ({ modo, setModo, toggle, esAvanzado: modo === "avanzado" }),
    [modo, setModo, toggle],
  );

  return <DensityContext.Provider value={valor}>{children}</DensityContext.Provider>;
}

export function useDensity() {
  const ctx = useContext(DensityContext);
  if (!ctx) throw new Error("useDensity debe usarse dentro de DensityProvider");
  return ctx;
}
