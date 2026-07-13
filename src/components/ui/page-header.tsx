import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Encabezado de página. Título + subtítulo a la izquierda, acciones a la
 * derecha. En escritorio muestra el toggle de modo (pasado como `acciones`).
 */
export function PageHeader({
  titulo,
  subtitulo,
  acciones,
  className,
}: {
  titulo: ReactNode;
  subtitulo?: ReactNode;
  acciones?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mb-6 flex flex-col gap-3 sm:mb-8 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="space-y-1">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{titulo}</h1>
        {subtitulo && (
          <p className="text-sm text-muted-foreground sm:text-base">{subtitulo}</p>
        )}
      </div>
      {acciones && <div className="flex items-center gap-2">{acciones}</div>}
    </div>
  );
}
