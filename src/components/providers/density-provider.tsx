"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

/**
 * Modo Simple / Avanzado (documento maestro 1 y 7.3.4).
 *
 * No son dos interfaces: es una preferencia de densidad sobre los MISMOS datos.
 * Los componentes leen `modo` de este contexto y ajustan qué columnas, cifras y
 * lenguaje muestran. Se persiste en localStorage.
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

export function DensityProvider({ children }: { children: ReactNode }) {
  const [modo, setModoState] = useState<Modo>("simple");

  useEffect(() => {
    const guardado = localStorage.getItem(STORAGE_KEY) as Modo | null;
    if (guardado === "simple" || guardado === "avanzado") setModoState(guardado);
  }, []);

  const setModo = (m: Modo) => {
    setModoState(m);
    localStorage.setItem(STORAGE_KEY, m);
  };

  const toggle = () => setModo(modo === "simple" ? "avanzado" : "simple");

  return (
    <DensityContext.Provider
      value={{ modo, setModo, toggle, esAvanzado: modo === "avanzado" }}
    >
      {children}
    </DensityContext.Provider>
  );
}

export function useDensity() {
  const ctx = useContext(DensityContext);
  if (!ctx) throw new Error("useDensity debe usarse dentro de DensityProvider");
  return ctx;
}
