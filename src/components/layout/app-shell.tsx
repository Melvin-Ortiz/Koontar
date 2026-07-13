"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Sidebar } from "./sidebar";
import { BottomNav } from "./bottom-nav";
import { TopBar } from "./top-bar";
import { RegistrarSheet } from "@/components/movimiento/registrar-sheet";

/**
 * Estructura de la aplicación. El sheet de "registrar transacción" es global:
 * lo abren el FAB móvil, el botón del sidebar y los accesos rápidos del
 * dashboard vía el contexto useRegistrar().
 */

const RegistrarContext = createContext<{ abrir: () => void }>({ abrir: () => {} });
export const useRegistrar = () => useContext(RegistrarContext);

export function AppShell({ children }: { children: ReactNode }) {
  const [registrarOpen, setRegistrarOpen] = useState(false);
  const abrir = () => setRegistrarOpen(true);

  return (
    <RegistrarContext.Provider value={{ abrir }}>
      <div className="min-h-dvh bg-background">
        <Sidebar onRegistrar={abrir} />

        <div className="lg:pl-[268px]">
          <TopBar />
          <main className="mx-auto w-full max-w-5xl px-4 pb-28 pt-4 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
            {children}
          </main>
        </div>

        <BottomNav onRegistrar={abrir} />
        <RegistrarSheet open={registrarOpen} onOpenChange={setRegistrarOpen} />
      </div>
    </RegistrarContext.Provider>
  );
}
