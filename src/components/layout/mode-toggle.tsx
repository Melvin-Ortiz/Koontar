"use client";

import { Gauge, Layers } from "lucide-react";
import { useDensity } from "@/components/providers/density-provider";
import { Segmented } from "@/components/ui/segmented";
import type { Modo } from "@/components/providers/density-provider";

/**
 * Toggle Modo Simple / Avanzado (7.3.4). Cambia la densidad de información en
 * todas las pantallas sin duplicar interfaces.
 */
export function ModeToggle({ size = "sm" }: { size?: "sm" | "default" }) {
  const { modo, setModo } = useDensity();
  return (
    <Segmented<Modo>
      size={size}
      valor={modo}
      onChange={setModo}
      opciones={[
        { valor: "simple", etiqueta: "Simple", icono: <Gauge /> },
        { valor: "avanzado", etiqueta: "Avanzado", icono: <Layers /> },
      ]}
    />
  );
}
