"use client";

import { useState, useRef, useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export interface DropdownMenuItem {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  variant?: "default" | "danger";
  separator?: boolean;
  disabled?: boolean;
  /** Motivo mostrado como tooltip nativo cuando `disabled` es true. */
  disabledReason?: string;
}

/**
 * Menú desplegable premium que usa un React Portal.
 * Renderiza el menú flotante en document.body para evitar problemas de
 * contexto de apilamiento (z-index) y desbordamiento (overflow: hidden).
 */
export function DropdownMenu({
  trigger,
  items,
  align = "end",
}: {
  trigger: ReactNode;
  items: DropdownMenuItem[];
  align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; placement: "up" | "down" }>({
    top: 0,
    left: 0,
    placement: "down",
  });

  const toggleMenu = () => {
    if (!open && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const scrollY = window.scrollY;
      const scrollX = window.scrollX;

      // El menú mide aprox. 180px de alto. Si no hay 200px libres abajo, abre hacia arriba
      const spaceBelow = viewportHeight - rect.bottom;
      const goesUp = spaceBelow < 200;

      // Calcular posiciones absolutas en el documento
      const top = goesUp
        ? rect.top + scrollY - 6 // un poco de margen hacia arriba
        : rect.bottom + scrollY + 6; // un poco de margen hacia abajo

      // Alineación horizontal
      // Por defecto el dropdown mide min-w-[180px]
      const dropdownWidth = 180;
      let left = rect.left + scrollX;
      if (align === "end") {
        left = rect.right + scrollX - dropdownWidth;
      }

      setCoords({
        top,
        left,
        placement: goesUp ? "up" : "down",
      });
    }
    setOpen((o) => !o);
  };

  // Cerrar al hacer clic fuera o hacer scroll
  useEffect(() => {
    if (!open) return;

    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        // Asegurarse de no cerrar si se hace clic en el menú del portal
        const portalMenu = document.getElementById("dropdown-portal-menu");
        if (portalMenu && portalMenu.contains(e.target as Node)) {
          return;
        }
        setOpen(false);
      }
    }

    function handleScroll() {
      // Cerrar en scroll para evitar que el menú flote desfasado
      setOpen(false);
    }

    document.addEventListener("pointerdown", handleOutsideClick);
    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      window.removeEventListener("scroll", handleScroll);
    };
  }, [open]);

  // Cerrar con Escape
  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex">
      <div
        role="button"
        tabIndex={0}
        className="outline-none"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleMenu();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggleMenu();
          }
        }}
      >
        {trigger}
      </div>

      {open && typeof document !== "undefined" &&
        createPortal(
          <div
            id="dropdown-portal-menu"
            className={cn(
              "fixed z-[9999] min-w-[180px] rounded-xl border border-border bg-popover p-1 shadow-lg animate-in fade-in-0 zoom-in-95",
              coords.placement === "up" ? "-translate-y-full origin-bottom" : "origin-top",
            )}
            style={{
              top: `${coords.top}px`,
              left: `${coords.left}px`,
            }}
          >
            {items.map((item, i) => (
              <div key={i}>
                {item.separator && i > 0 && (
                  <div className="my-1 h-px bg-border" />
                )}
                <button
                  type="button"
                  title={item.disabled ? item.disabledReason : undefined}
                  aria-disabled={item.disabled}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-colors",
                    item.disabled
                      ? "cursor-not-allowed text-muted-foreground/50"
                      : item.variant === "danger"
                        ? "text-negative hover:bg-negative/10"
                        : "text-foreground hover:bg-muted",
                  )}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (item.disabled) return;
                    item.onClick();
                    setOpen(false);
                  }}
                >
                  {item.icon && (
                    <span className="flex size-4 shrink-0 items-center justify-center">
                      {item.icon}
                    </span>
                  )}
                  {item.label}
                </button>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
