"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { Wordmark } from "./brand";
import { ThemeToggle } from "./theme-toggle";
import { MenuPerfil } from "./menu-perfil";
import type { PerfilUsuario } from "./app-shell";

/**
 * Encabezado superior (solo móvil/tablet), según el prototipo: logo a la
 * izquierda; campana con indicador y avatar a la derecha.
 *
 * La campana llevaba un punto encendido SIEMPRE y no llevaba a ninguna parte.
 * Ahora abre `/alertas` y el punto solo aparece si de verdad hay avisos sin
 * leer: un indicador permanente enseña al usuario a ignorarlo, y entonces
 * tampoco sirve el día que sí importa.
 */
export function TopBar({
  perfil,
  alertasNoLeidas = 0,
}: {
  perfil?: PerfilUsuario;
  alertasNoLeidas?: number;
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-border/60 bg-background/85 backdrop-blur-xl lg:hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2">
          <Wordmark size="sm" />
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Link
            href="/alertas"
            aria-label={
              alertasNoLeidas > 0
                ? `Avisos: ${alertasNoLeidas} sin leer`
                : "Avisos"
            }
            className="relative flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Bell className="size-[19px]" />
            {alertasNoLeidas > 0 && (
              <span className="absolute right-2 top-2 size-2 rounded-full bg-primary ring-2 ring-background" />
            )}
          </Link>
          <MenuPerfil align="bottom" perfil={perfil} />
        </div>
      </div>
    </header>
  );
}

