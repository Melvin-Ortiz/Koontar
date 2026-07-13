"use client";

import { Dialog } from "@base-ui-components/react/dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Hoja modal. Mobile-first: en móvil se comporta como bottom sheet (sube desde
 * abajo, agarradera visible); en pantallas ≥ sm es un diálogo centrado. Un solo
 * componente, dos densidades — mismo principio que el resto del sistema.
 */

export const Sheet = Dialog.Root;
export const SheetTrigger = Dialog.Trigger;
export const SheetClose = Dialog.Close;

export function SheetContent({
  children,
  title,
  description,
  className,
  size = "default",
}: {
  children: ReactNode;
  title?: string;
  description?: string;
  className?: string;
  size?: "default" | "lg" | "full";
}) {
  const maxW = {
    default: "sm:max-w-md",
    lg: "sm:max-w-lg",
    full: "sm:max-w-2xl",
  }[size];

  return (
    <Dialog.Portal>
      <Dialog.Backdrop
        className={cn(
          "fixed inset-0 z-50 bg-foreground/35 backdrop-blur-[2px]",
          "transition-opacity duration-300",
          "data-[starting-style]:opacity-0 data-[ending-style]:opacity-0",
        )}
      />
      <Dialog.Popup
        className={cn(
          "fixed z-50 flex flex-col bg-popover text-popover-foreground shadow-xl outline-none",
          // Móvil: bottom sheet
          "inset-x-0 bottom-0 max-h-[92dvh] rounded-t-3xl border-t border-border",
          // Escritorio: diálogo centrado
          "sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:max-h-[88dvh] sm:w-full sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:border",
          maxW,
          // Transiciones
          "transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]",
          "data-[starting-style]:translate-y-full data-[ending-style]:translate-y-full",
          "sm:data-[starting-style]:translate-y-[calc(-50%+8px)] sm:data-[ending-style]:translate-y-[calc(-50%+8px)]",
          "sm:data-[starting-style]:opacity-0 sm:data-[ending-style]:opacity-0 sm:data-[starting-style]:scale-95 sm:data-[ending-style]:scale-95",
          className,
        )}
      >
        {/* Agarradera (solo móvil) */}
        <div className="mx-auto mt-3 h-1.5 w-10 shrink-0 rounded-full bg-border sm:hidden" />

        {(title || description) && (
          <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-4 sm:pt-6">
            <div className="space-y-1">
              {title && (
                <Dialog.Title className="text-lg font-bold tracking-tight">
                  {title}
                </Dialog.Title>
              )}
              {description && (
                <Dialog.Description className="text-sm text-muted-foreground">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close
              className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              aria-label="Cerrar"
            >
              <X className="size-5" />
            </Dialog.Close>
          </div>
        )}

        <div className="flex-1 overflow-y-auto overscroll-contain px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2">
          {children}
        </div>
      </Dialog.Popup>
    </Dialog.Portal>
  );
}
