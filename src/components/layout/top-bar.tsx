"use client";

import { LogoMark } from "./brand";
import { ModeToggle } from "./mode-toggle";
import { ThemeToggle } from "./theme-toggle";

/**
 * Encabezado superior (solo móvil/tablet). El sidebar cubre la identidad en
 * escritorio, así que esta barra desaparece en ≥ lg.
 */
export function TopBar() {
  return (
    <header className="sticky top-0 z-20 border-b border-border/70 bg-background/80 backdrop-blur-xl lg:hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2">
          <LogoMark className="size-8" />
          <span className="text-base font-extrabold tracking-tight">Koontar</span>
        </div>
        <div className="flex items-center gap-1.5">
          <ModeToggle />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
