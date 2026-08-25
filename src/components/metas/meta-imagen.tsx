"use client";

import { cn } from "@/lib/utils";
import { DynamicIcon } from "@/components/ui/icon";
import { galeriaImagenesBase } from "@/lib/metas-catalogo";

/**
 * Thumbnail de imagen para metas. Renderiza la imagen de la galería base
 * como un gradiente con ícono superpuesto, o muestra una imagen custom
 * (data URL subida por el usuario).
 */
export function MetaImagen({
  imagenId,
  icono,
  color,
  className,
  size = "md",
}: {
  imagenId?: string;
  icono?: string;
  color?: string;
  className?: string;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const dims = {
    sm: "size-10 rounded-xl",
    md: "size-14 rounded-2xl",
    lg: "size-20 rounded-2xl",
    xl: "h-32 w-full rounded-2xl",
  }[size];

  const iconDims = {
    sm: "size-5",
    md: "size-7",
    lg: "size-9",
    xl: "size-12",
  }[size];

  // Si es una data URL (imagen custom subida por el usuario)
  if (imagenId && imagenId.startsWith("data:")) {
    return (
      <div
        className={cn(
          "shrink-0 overflow-hidden bg-cover bg-center shadow-sm",
          dims,
          className,
        )}
        style={{ backgroundImage: `url(${imagenId})` }}
      />
    );
  }

  // Buscar en galería base
  const galeriaItem = imagenId
    ? galeriaImagenesBase.find((g) => g.id === imagenId)
    : null;

  if (galeriaItem && galeriaItem.url) {
    return (
      <div
        className={cn(
          "shrink-0 overflow-hidden bg-cover bg-center shadow-sm",
          dims,
          className,
        )}
        style={{ backgroundImage: `url(${galeriaItem.url})` }}
      />
    );
  }

  // Fallback: usar ícono y color de la meta
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center text-white shadow-sm",
        dims,
        className,
      )}
      style={{
        background: `linear-gradient(145deg, color-mix(in oklch, var(--${color || "chart-1"}) 100%, white 12%), var(--${color || "chart-1"}) 55%, color-mix(in oklch, var(--${color || "chart-1"}) 100%, black 16%))`,
        boxShadow:
          "inset 0 1px 0 color-mix(in oklch, white 30%, transparent), 0 1px 2px color-mix(in oklch, black 18%, transparent)",
      }}
    >
      <DynamicIcon
        name={icono}
        className={cn(iconDims, "drop-shadow-[0_1px_1px_rgba(0,0,0,0.15)]")}
      />
    </div>
  );
}
