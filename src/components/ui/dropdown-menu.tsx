"use client";

import { useState, useRef, useEffect, useCallback, type ReactNode } from "react";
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
  etiqueta,
}: {
  trigger: ReactNode;
  /**
   * Nombre accesible del disparador.
   *
   * El disparador es un `role="button"` cuyo contenido suele ser solo un icono
   * (los tres puntos), asi que sin esto un lector de pantalla lo anuncia como
   * "boton" a secas — y en una lista de movimientos hay uno por fila, todos
   * indistinguibles. Tambien es lo que permite localizarlo en las pruebas sin
   * depender de la posicion en el DOM.
   */
  etiqueta?: string;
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

  /**
   * Recalcula dónde va el menú a partir de la posición ACTUAL del disparador.
   *
   * Se usa al abrir y también al hacer scroll o redimensionar: el menú es
   * `position: fixed`, así que si la página se mueve bajo él hay que volver a
   * anclarlo. Antes, en vez de reanclarlo, el scroll lo CERRABA — ver la nota
   * del efecto de abajo.
   */
  const recalcularPosicion = useCallback(() => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const viewportHeight = window.innerHeight;

      // El menú mide aprox. 180px de alto. Si no hay 200px libres abajo, abre hacia arriba
      const spaceBelow = viewportHeight - rect.bottom;
      const goesUp = spaceBelow < 200;

      // COORDENADAS DE VIEWPORT, no de documento.
      //
      // El menú se pinta con `position: fixed`, así que `top`/`left` se miden
      // desde el borde de la ventana. Aquí se sumaba `window.scrollY`/`scrollX`
      // —lo correcto para `position: absolute`— y el menú acababa desplazado
      // hacia abajo exactamente lo que la página estuviera scrolleada: en una
      // lista larga de movimientos a 320px, fuera de la pantalla por completo.
      // El menú existía en el DOM pero era inalcanzable.
      //
      // `getBoundingClientRect()` YA devuelve coordenadas de viewport; no hay
      // que corregirlas.
      const top = goesUp
        ? rect.top - 6 // un poco de margen hacia arriba
        : rect.bottom + 6; // un poco de margen hacia abajo

      // Alineación horizontal
      // Por defecto el dropdown mide min-w-[180px]
      const dropdownWidth = 180;
      let left = rect.left;
      if (align === "end") {
        left = rect.right - dropdownWidth;
      }

      // A 320px, un menú alineado a la derecha de un disparador cercano al
      // borde izquierdo se saldría por la izquierda.
      left = Math.max(8, Math.min(left, window.innerWidth - dropdownWidth - 8));

      setCoords({
        top,
        left,
        placement: goesUp ? "up" : "down",
      });
    }
    // `align` es lo unico externo que usa: memorizarla mantiene estable la
    // referencia que el efecto de scroll registra y da de baja.
  }, [align]);

  const toggleMenu = () => {
    if (!open) recalcularPosicion();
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

    /**
     * Al hacer scroll se REANCLA el menú, no se cierra.
     *
     * Cerrarlo era el comportamiento anterior y producía un fallo real en
     * pantallas pequeñas: el usuario toca los tres puntos de una fila baja de
     * la lista, el menú abre parcialmente fuera de vista, hace scroll para
     * verlo entero — y desaparece. Desde su punto de vista, el menú "no
     * funciona" unas veces sí y otras no, según dónde estuviera la fila.
     *
     * `true` en la captura: los eventos de scroll de un contenedor interno no
     * burbujean hasta `window`, y en esta app la lista de movimientos puede
     * tener su propio scroll. Sin capturar, el menú se quedaría flotando
     * desanclado justo en el caso que más importa.
     */
    function handleScroll() {
      recalcularPosicion();
    }

    document.addEventListener("pointerdown", handleOutsideClick);
    window.addEventListener("scroll", handleScroll, { passive: true, capture: true });
    window.addEventListener("resize", handleScroll, { passive: true });

    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      window.removeEventListener("scroll", handleScroll, { capture: true });
      window.removeEventListener("resize", handleScroll);
    };
  }, [open, recalcularPosicion]);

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
        aria-label={etiqueta}
        aria-haspopup="menu"
        aria-expanded={open}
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
