import { cn } from "@/lib/utils";
import type { Semaforo as SemaforoColor } from "@/lib/demo-data";

/**
 * Semáforo financiero (verde / amarillo / rojo). Punto o pastilla según uso.
 * Los umbrales que deciden el color viven en los datos/parámetros (regla de
 * "cero números mágicos"); este componente solo pinta el resultado.
 */

const COLORES: Record<SemaforoColor, string> = {
  verde: "bg-positive",
  amarillo: "bg-caution",
  rojo: "bg-negative",
};

const COLORES_TEXTO: Record<SemaforoColor, string> = {
  verde: "text-positive",
  amarillo: "text-caution",
  rojo: "text-negative",
};

const COLORES_SUAVE: Record<SemaforoColor, string> = {
  verde: "bg-positive-subtle text-positive",
  amarillo: "bg-caution-subtle text-caution",
  rojo: "bg-negative-subtle text-negative",
};

export function SemaforoPunto({
  estado,
  pulso = false,
  className,
}: {
  estado: SemaforoColor;
  pulso?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("relative flex size-2.5", className)}>
      {pulso && (
        <span
          className={cn(
            "absolute inline-flex h-full w-full animate-ping rounded-full opacity-60",
            COLORES[estado],
          )}
        />
      )}
      <span className={cn("relative inline-flex size-2.5 rounded-full", COLORES[estado])} />
    </span>
  );
}

export function SemaforoPill({
  estado,
  children,
  className,
}: {
  estado: SemaforoColor;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
        COLORES_SUAVE[estado],
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", COLORES[estado])} />
      {children}
    </span>
  );
}

export { COLORES as semaforoBg, COLORES_TEXTO as semaforoText, COLORES_SUAVE as semaforoSuave };
