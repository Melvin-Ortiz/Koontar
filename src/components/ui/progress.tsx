import { cn } from "@/lib/utils";
import type { Semaforo } from "@/lib/demo-data";

const RELLENO: Record<Semaforo | "primary" | "accent", string> = {
  verde: "bg-positive",
  amarillo: "bg-caution",
  rojo: "bg-negative",
  primary: "bg-primary",
  accent: "bg-accent",
};

/**
 * Barra de progreso. Acepta un color de semáforo o de marca. El valor puede
 * superar 100 (sobregasto): la barra se satura y muestra el desborde en rojo.
 */
export function Progress({
  valor,
  color = "primary",
  className,
  alto = "default",
  mostrarDesborde = false,
}: {
  valor: number;
  color?: Semaforo | "primary" | "accent";
  className?: string;
  alto?: "sm" | "default" | "lg";
  mostrarDesborde?: boolean;
}) {
  const pct = Math.max(0, Math.min(100, valor));
  const hayDesborde = valor > 100;
  const alturas = { sm: "h-1.5", default: "h-2.5", lg: "h-3.5" };

  return (
    <div
      className={cn(
        "w-full overflow-hidden rounded-full bg-muted",
        alturas[alto],
        className,
      )}
      role="progressbar"
      aria-valuenow={Math.round(valor)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-500 ease-out",
          hayDesborde && mostrarDesborde ? RELLENO.rojo : RELLENO[color],
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
