"use client";

import { Delete } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Teclado numérico grande, mobile-first. La entrada de monto es la acción más
 * frecuente del sistema, así que merece objetivos táctiles amplios en lugar de
 * un input diminuto.
 */
export function Keypad({
  onKey,
  onDelete,
  className,
}: {
  onKey: (d: string) => void;
  onDelete: () => void;
  className?: string;
}) {
  const teclas = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0"];

  return (
    <div className={cn("grid grid-cols-3 gap-2", className)}>
      {teclas.map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => onKey(t)}
          className="flex h-14 items-center justify-center rounded-2xl bg-muted/60 text-xl font-semibold text-foreground transition-colors hover:bg-muted active:bg-secondary"
        >
          {t}
        </button>
      ))}
      <button
        type="button"
        onClick={onDelete}
        aria-label="Borrar"
        className="flex h-14 items-center justify-center rounded-2xl bg-muted/60 text-foreground transition-colors hover:bg-muted active:bg-secondary"
      >
        <Delete className="size-6" />
      </button>
    </div>
  );
}
