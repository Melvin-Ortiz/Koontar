"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { gruposSidebar } from "./nav-config";
import { Wordmark } from "./brand";
import { ThemeToggle } from "./theme-toggle";
import { MenuPerfil } from "./menu-perfil";
import type { PerfilUsuario } from "./app-shell";

/**
 * Barra lateral de escritorio (≥ lg): navegación agrupada, acción principal,
 * perfil y tema. En móvil no existe — ahí mandan la barra inferior y "Más".
 */
export function Sidebar({
  onRegistrar,
  perfil,
}: {
  onRegistrar: () => void;
  perfil?: PerfilUsuario;
}) {
  const pathname = usePathname();
  const usuario = perfil?.nombre ?? "Usuario";
  const email = perfil?.email ?? "";

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[268px] flex-col border-r border-sidebar-border bg-sidebar lg:flex">
      <div className="px-5 pb-1 pt-6">
        <Wordmark showTagline />
      </div>

      <div className="px-4 py-4">
        <button
          type="button"
          onClick={onRegistrar}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary-hover hover:shadow-md active:scale-[0.98]"
        >
          <Plus className="size-[18px]" />
          Nueva transacción
        </button>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-1">
        {gruposSidebar.map((grupo, gi) => (
          <div key={gi} className="space-y-0.5">
            {grupo.titulo && (
              <p className="px-3 pb-1 pt-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground/80">
                {grupo.titulo}
              </p>
            )}
            {grupo.items.map((item) => {
              const activo =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold transition-colors",
                    activo
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
                  )}
                >
                  <Icon
                    className={cn(
                      "size-[19px]",
                      activo
                        ? "text-sidebar-primary"
                        : "text-muted-foreground group-hover:text-sidebar-foreground",
                    )}
                  />
                  {item.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="border-t border-sidebar-border p-3">
        <div className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-sidebar-accent/50">
          <MenuPerfil align="top" className="shrink-0" perfil={perfil} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{usuario}</p>
            <p className="truncate text-xs text-muted-foreground">{email}</p>
          </div>
          <Link
            href="/configuracion"
            aria-label="Configuración"
            className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Settings className="size-4" />
          </Link>
          <ThemeToggle />
        </div>
      </div>
    </aside>
  );
}

