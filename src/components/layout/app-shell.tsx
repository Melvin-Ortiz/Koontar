"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Sidebar } from "./sidebar";
import { BottomNav } from "./bottom-nav";
import { TopBar } from "./top-bar";
import { RegistrarSheet } from "@/components/movimiento/registrar-sheet";
import type { CuentaDB } from "@/lib/queries/cuentas";
import type { CategoriaDB } from "@/lib/queries/categorias";
import type { TarjetaDB } from "@/lib/queries/tarjetas";
import type { DeudaDB } from "@/lib/queries/deudas";
import type { MovimientoDB } from "@/lib/queries/movimientos";

/**
 * Estructura de la aplicación. El sheet de "registrar transacción" es global:
 * lo abren el FAB móvil, el botón del sidebar y los accesos rápidos del
 * dashboard vía el contexto useRegistrar() -- y también "Editar" desde la
 * lista de Transacciones, pasando el movimiento a precargar en vez de abrir
 * en blanco. Un solo sheet, dos modos (mismo principio que Modo Simple/
 * Avanzado: un componente, no dos).
 *
 * Los datos de cuentas, categorías, tarjetas y etiquetas son Server-side
 * y se pasan como props desde el layout (Server Component) para que el sheet
 * no dependa de fetch de cliente.
 */

const RegistrarContext = createContext<{ abrir: (movimientoEditar?: MovimientoDB) => void }>({
  abrir: () => {},
});
export const useRegistrar = () => useContext(RegistrarContext);

/** Datos mínimos del perfil del usuario autenticado */
export interface PerfilUsuario {
  nombre: string;
  email: string;
  inicial: string;
}

export interface AppShellProps {
  children: ReactNode;
  cuentas: CuentaDB[];
  categorias: CategoriaDB[];
  tarjetas: TarjetaDB[];
  deudas: DeudaDB[];
  etiquetasMap: Record<string, string>;
  perfil: PerfilUsuario;
  /** Avisos sin leer, para el punto de la campana. Lo cuenta el layout servidor. */
  alertasNoLeidas?: number;
}

export function AppShell({
  children,
  cuentas,
  categorias,
  tarjetas,
  deudas,
  etiquetasMap,
  perfil,
  alertasNoLeidas = 0,
}: AppShellProps) {
  const [registrarOpen, setRegistrarOpen] = useState(false);
  const [movimientoEditar, setMovimientoEditar] = useState<MovimientoDB | null>(null);
  const abrir = (editar?: MovimientoDB) => {
    setMovimientoEditar(editar ?? null);
    setRegistrarOpen(true);
  };

  return (
    <RegistrarContext.Provider value={{ abrir }}>
      <div className="min-h-dvh bg-background">
        <Sidebar onRegistrar={() => abrir()} perfil={perfil} />

        <div className="lg:pl-[268px]">
          <TopBar perfil={perfil} alertasNoLeidas={alertasNoLeidas} />
          <main className="mx-auto w-full max-w-5xl px-4 pb-28 pt-4 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
            {children}
          </main>
        </div>

        <BottomNav onRegistrar={() => abrir()} />
        <RegistrarSheet
          open={registrarOpen}
          onOpenChange={(o) => {
            setRegistrarOpen(o);
            if (!o) setMovimientoEditar(null);
          }}
          cuentas={cuentas}
          categorias={categorias}
          tarjetas={tarjetas}
          deudas={deudas}
          etiquetasMap={etiquetasMap}
          movimientoEditar={movimientoEditar}
        />
      </div>
    </RegistrarContext.Provider>
  );
}
