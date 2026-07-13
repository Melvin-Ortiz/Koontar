"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { navItems } from "./nav-config";
import { Wordmark } from "./brand";
import { ModeToggle } from "./mode-toggle";
import { ThemeToggle } from "./theme-toggle";
import { espacio } from "@/lib/demo-data";

/**
 * Barra lateral de escritorio (≥ lg). Fija, con navegación, acción principal
 * de registrar, controles de modo/tema y el espacio activo.
 */
export function Sidebar({ onRegistrar }: { onRegistrar: () => void }) {
  const pathname = usePathname();

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r border-sidebar-border bg-sidebar lg:flex">
      <div className="px-5 pb-2 pt-6">
        <Wordmark showTagline />
      </div>

      <div className="px-4 py-4">
        <button
          type="button"
          onClick={onRegistrar}
          className="brand-gradient flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:shadow-md active:scale-[0.98]"
        >
          <Plus className="size-[18px]" />
          Registrar movimiento
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-2">
        {navItems.map((item) => {
          const activo =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors",
                activo
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
              )}
            >
              <Icon
                className={cn(
                  "size-[20px] transition-colors",
                  activo ? "text-sidebar-primary" : "text-muted-foreground group-hover:text-sidebar-foreground",
                )}
              />
              {item.label}
              {activo && (
                <span className="ml-auto size-1.5 rounded-full bg-sidebar-primary" />
              )}
            </Link>
          );
        })}
      </nav>

      <div className="space-y-4 border-t border-sidebar-border p-4">
        <div className="space-y-2">
          <span className="px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Modo de vista
          </span>
          <ModeToggle />
        </div>

        <div className="flex items-center gap-3 rounded-xl bg-sidebar-accent/50 p-2.5">
          <div className="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
            {espacio.inicial}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{espacio.usuario}</p>
            <p className="truncate text-xs text-muted-foreground">{espacio.nombre}</p>
          </div>
          <ThemeToggle />
        </div>
      </div>
    </aside>
  );
}
