import { Money } from "@/components/ui/money";
import { resumen } from "@/lib/demo-data";

/**
 * Insight de gasto hormiga (5.1.3, 5.14). El valor de lo pequeño se vuelve
 * visible al agregarlo y proyectarlo al año — ese número despierta conciencia.
 */
export function HormigaInsight() {
  const anual = resumen.gastoHormigaMes * 12;
  return (
    <div className="relative overflow-hidden rounded-2xl border border-accent/30 bg-accent-subtle p-5">
      <span className="pointer-events-none absolute -right-3 -top-4 text-7xl opacity-15">🐜</span>
      <div className="relative">
        <p className="text-sm font-bold text-accent-foreground">Gasto hormiga del mes</p>
        <Money monto={resumen.gastoHormigaMes} decimales={false} className="mt-1 block text-3xl text-accent-foreground" />
        <p className="mt-2 text-sm text-accent-foreground/80">
          A este ritmo, al año se irían{" "}
          <Money monto={anual} decimales={false} className="text-sm text-accent-foreground" /> en pequeños
          gastos casi invisibles.
        </p>
      </div>
    </div>
  );
}
