import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { formatPorcentaje } from "@/lib/format";
import { presupuesto } from "@/lib/demo-data";

const MACROS = [
  { key: "necesidad", label: "Necesidades", objetivo: 50, color: "chart-1" },
  { key: "deseo", label: "Deseos", objetivo: 30, color: "chart-3" },
  { key: "ahorro_deuda", label: "Ahorro y deuda", objetivo: 20, color: "chart-2" },
] as const;

/**
 * Vista 50/30/20 como "lente" sobre el mismo presupuesto (5.2.7). No es otro
 * módulo: mapea las categorías a tres macro-grupos y compara el real contra la
 * meta. Los porcentajes son editables en el sistema real.
 */
export function Macro503020() {
  const total = presupuesto.lineas.reduce((s, l) => s + l.gastado, 0);
  const datos = MACROS.map((m) => {
    const monto = presupuesto.lineas
      .filter((l) => l.macro === m.key)
      .reduce((s, l) => s + l.gastado, 0);
    return { ...m, monto, real: total > 0 ? (monto / total) * 100 : 0 };
  });

  return (
    <Card>
      <CardHeader className="space-y-1">
        <CardTitle>Vista 50 / 30 / 20</CardTitle>
        <CardDescription>Cómo se reparte tu gasto entre lo esencial, lo opcional y el ahorro</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Barra apilada */}
        <div className="flex h-3.5 w-full overflow-hidden rounded-full">
          {datos.map((d) => (
            <div
              key={d.key}
              style={{ width: `${d.real}%`, background: `var(--${d.color})` }}
              className="h-full first:rounded-l-full last:rounded-r-full"
            />
          ))}
        </div>

        <div className="grid grid-cols-3 gap-3">
          {datos.map((d) => {
            const desvia = d.real - d.objetivo;
            return (
              <div key={d.key} className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full" style={{ background: `var(--${d.color})` }} />
                  <span className="text-xs font-semibold text-muted-foreground">{d.label}</span>
                </div>
                <p className="tabular text-lg font-extrabold">{formatPorcentaje(d.real)}</p>
                <p className="text-[11px] text-muted-foreground">
                  meta {d.objetivo}%{" "}
                  <span className={desvia > 3 && d.key !== "ahorro_deuda" ? "text-caution" : "text-muted-foreground"}>
                    ({desvia > 0 ? "+" : ""}
                    {Math.round(desvia)})
                  </span>
                </p>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
