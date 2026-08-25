"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Campo cuyo "control" es un grupo de botones, no un `<input>`.
 *
 * Existe porque `<label>` no sirve aquí y usarlo era el error: una etiqueta
 * solo puede nombrar UN control de formulario, y un grupo de botones de
 * selección (tipo de cuenta, tipo de meta) no es uno. El lector de pantalla
 * anunciaba los botones sueltos, sin decir nunca de qué eran opciones.
 *
 * `role="group"` + `aria-labelledby` es la construcción correcta: nombra al
 * conjunto, y cada botón mantiene su propio nombre accesible.
 *
 * El estado seleccionado lo sigue expresando cada botón con `aria-pressed`;
 * este componente no lo gestiona, solo etiqueta el grupo.
 */
export function GrupoCampo({
  etiqueta,
  children,
  className,
  etiquetaClassName,
}: {
  etiqueta: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  etiquetaClassName?: string;
}) {
  const id = useId();

  return (
    <div role="group" aria-labelledby={id} className={cn("flex flex-col gap-1.5", className)}>
      <span
        id={id}
        className={cn(
          "text-xs font-bold uppercase tracking-wide text-muted-foreground/80",
          etiquetaClassName,
        )}
      >
        {etiqueta}
      </span>
      {children}
    </div>
  );
}
