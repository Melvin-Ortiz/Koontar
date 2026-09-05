"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { User, Settings, LogOut } from "lucide-react";
import { useDensity } from "@/components/providers/density-provider";
import { signOutAction } from "@/app/(app)/mas/actions";
import { cn } from "@/lib/utils";
import type { PerfilUsuario } from "./app-shell";

interface MenuPerfilProps {
  align?: "top" | "bottom";
  className?: string;
  perfil?: PerfilUsuario;
}

export function MenuPerfil({ align = "bottom", className, perfil }: MenuPerfilProps) {
  const [abierto, setAbierto] = useState(false);
  const { modo, setModo } = useDensity();
  const menuRef = useRef<HTMLDivElement>(null);

  const inicial = perfil?.inicial ?? "U";
  const usuario = perfil?.nombre ?? "Usuario";
  const email = perfil?.email ?? "";

  // Cerrar el menú si se hace clic fuera del componente
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setAbierto(false);
      }
    }
    if (abierto) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [abierto]);

  return (
    <div className={cn("relative", className)} ref={menuRef}>
      {/* Botón disparador (Trigger) */}
      <button
        type="button"
        onClick={() => setAbierto(!abierto)}
        aria-expanded={abierto}
        aria-haspopup="menu"
        className={cn(
          "flex size-8 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground transition-all duration-200 hover:brightness-115 active:scale-95 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-background",
          abierto && "ring-2 ring-primary ring-offset-2"
        )}
      >
        {inicial}
      </button>

      {/* Menú Desplegable */}
      {abierto && (
        <div
          className={cn(
            "absolute right-0 z-[60] w-64 rounded-2xl border border-border/80 bg-popover p-2 text-popover-foreground shadow-lg backdrop-blur-md transition-all animate-scale-in focus:outline-none",
            align === "top" ? "bottom-full mb-2 origin-bottom-right" : "top-full mt-2 origin-top-right"
          )}
          role="menu"
        >
          {/* Cabecera del Perfil */}
          <div className="flex items-center gap-2.5 px-3 py-2 border-b border-border/40">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
              {inicial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold leading-tight">{usuario}</p>
              <p className="truncate text-[10px] text-muted-foreground">{email}</p>
            </div>
          </div>

          {/* Opciones */}
          <div className="py-1 space-y-0.5">
            <Link
              href="/mas"
              onClick={() => setAbierto(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-foreground/90 transition-colors hover:bg-muted/70 hover:text-foreground"
              role="menuitem"
            >
              <User className="size-4 text-muted-foreground" />
              Mi cuenta
            </Link>

            <Link
              href="/configuracion"
              onClick={() => setAbierto(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-foreground/90 transition-colors hover:bg-muted/70 hover:text-foreground"
              role="menuitem"
            >
              <Settings className="size-4 text-muted-foreground" />
              Configuración
            </Link>

            {/* Selector de Modo Rápido (Normal/Avanzado) */}
            <div className="flex flex-col gap-1 rounded-xl bg-muted/30 dark:bg-muted/10 p-2.5 mt-1 border border-border/30">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Modo de Interfaz
                </span>
                <span className="rounded-md bg-primary-subtle px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider text-primary uppercase">
                  {modo === "avanzado" ? "Avanzado" : "Normal"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1 mt-1.5">
                <button
                  type="button"
                  onClick={() => setModo("simple")}
                  className={cn(
                    "py-1.5 px-2 rounded-lg text-[11px] font-extrabold tracking-wide transition-all",
                    modo === "simple"
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
                  )}
                >
                  Normal
                </button>
                <button
                  type="button"
                  onClick={() => setModo("avanzado")}
                  className={cn(
                    "py-1.5 px-2 rounded-lg text-[11px] font-extrabold tracking-wide transition-all",
                    modo === "avanzado"
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
                  )}
                >
                  Avanzado
                </button>
              </div>
            </div>
          </div>

          {/* Cerrar Sesión */}
          <div className="pt-1 mt-1 border-t border-border/40">
            <form action={signOutAction} onSubmit={() => setAbierto(false)}>
              <button
                type="submit"
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-negative hover:bg-negative/10 dark:hover:bg-negative/20 transition-colors text-left"
                role="menuitem"
              >
                <LogOut className="size-4 shrink-0" />
                Cerrar sesión
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

