"use client";

import { useState, type ReactNode } from "react";
import { Sidebar } from "./sidebar";
import { BottomNav } from "./bottom-nav";
import { TopBar } from "./top-bar";
import { RegistrarSheet } from "@/components/movimiento/registrar-sheet";

/**
 * Estructura de la aplicación. Mantiene el estado del sheet de "registrar
 * movimiento" para que tanto el FAB móvil como el botón del sidebar lo abran.
 * Layout responsive: sidebar fijo en ≥ lg, barra inferior + top bar en móvil.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const [registrarOpen, setRegistrarOpen] = useState(false);
  const abrir = () => setRegistrarOpen(true);

  return (
    <div className="min-h-dvh bg-background">
      <Sidebar onRegistrar={abrir} />

      <div className="lg:pl-[264px]">
        <TopBar />
        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-4 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
          {children}
        </main>
      </div>

      <BottomNav onRegistrar={abrir} />
      <RegistrarSheet open={registrarOpen} onOpenChange={setRegistrarOpen} />
    </div>
  );
}
