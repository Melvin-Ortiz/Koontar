"use client";

import { cn } from "@/lib/utils";

export interface OpcionSegmento<T extends string> {
  valor: T;
  etiqueta: string;
  icono?: React.ReactNode;
}

/**
 * Control segmentado con "pastilla" deslizante. Se usa para el toggle
 * Simple/Avanzado y para seleccionar el tipo de movimiento.
 */
export function Segmented<T extends string>({
  opciones,
  valor,
  onChange,
  className,
  size = "default",
}: {
  opciones: OpcionSegmento<T>[];
  valor: T;
  onChange: (v: T) => void;
  className?: string;
  size?: "sm" | "default";
}) {
  const idx = Math.max(0, opciones.findIndex((o) => o.valor === valor));
  const ancho = 100 / opciones.length;
  const altura = size === "sm" ? "h-9" : "h-11";

  return (
    <div
      className={cn(
        "relative isolate grid rounded-full bg-muted p-1",
        altura,
        className,
      )}
      style={{ gridTemplateColumns: `repeat(${opciones.length}, minmax(0, 1fr))` }}
      role="tablist"
    >
      {/* Pastilla activa */}
      <span
        aria-hidden
        className="absolute inset-y-1 z-0 rounded-full bg-card shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={{
          width: `calc(${ancho}% - 4px)`,
          transform: `translateX(calc(${idx * 100}% + ${idx * 4}px))`,
          left: 4,
        }}
      />
      {opciones.map((o) => {
        const activo = o.valor === valor;
        return (
          <button
            key={o.valor}
            type="button"
            role="tab"
            aria-selected={activo}
            onClick={() => onChange(o.valor)}
            className={cn(
              "relative z-10 flex items-center justify-center gap-1.5 rounded-full px-2 font-semibold transition-colors duration-200 [&_svg]:size-4",
              size === "sm" ? "text-xs" : "text-sm",
              activo ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.icono}
            {o.etiqueta}
          </button>
        );
      })}
    </div>
  );
}
