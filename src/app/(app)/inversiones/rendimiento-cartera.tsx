import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { cn } from "@/lib/utils";
import { analizarCartera, type PosicionCartera } from "@/lib/inversiones";
import type { PosicionInversion } from "@/lib/queries/inversiones";

/** Etiquetas legibles del enum `clase_activo`. */
const NOMBRE_CLASE: Record<string, string> = {
  renta_fija_bancaria: "Renta fija bancaria",
  renta_fija_mercado: "Renta fija de mercado",
  fondos: "Fondos",
  renta_variable: "Renta variable",
  cripto: "Cripto",
  bienes_raices: "Bienes raíces",
  otros: "Otros",
};

function Pct({ valor, className }: { valor: number | null; className?: string }) {
  if (valor === null) {
    return <span className="text-muted-foreground">—</span>;
  }
  const positivo = valor >= 0;
  return (
    <span className={cn(positivo ? "text-positive" : "text-negative", className)}>
      {positivo ? "+" : ""}
      {valor.toFixed(2)}%
    </span>
  );
}

/**
 * Análisis de rendimiento de la cartera: ROI, CAGR y concentración.
 *
 * Todo el cálculo vive en `src/lib/inversiones.ts` (motor puro con 25 tests);
 * aquí solo se presenta. La conversión a `number` ocurre en este borde y solo
 * alimenta ratios — los importes se siguen mostrando con <Money/> desde el
 * string exacto de NUMERIC.
 */
export function RendimientoCartera({
  posiciones,
  hoyIso,
}: {
  posiciones: PosicionInversion[];
  hoyIso: string;
}) {
  const entrada: PosicionCartera[] = posiciones
    .filter((p) => p.valor_mercado != null && p.costo_promedio_ponderado != null)
    .map((p) => ({
      activoId: p.activo_inversion_id,
      nombre: p.nombre,
      clase: p.clase,
      costoTotal: Number(p.costo_promedio_ponderado) * Number(p.cantidad_actual),
      valorMercado: Number(p.valor_mercado),
      // Desde 20260823150000 la vista expone la fecha de la primera compra.
      // Sigue pudiendo ser null (posición sin operaciones de compra activas), y
      // en ese caso el motor devuelve `null` antes que inventar un CAGR — mejor
      // un guion que una cifra que el usuario tomaría por promesa de rendimiento.
      fechaPrimeraCompra: p.primera_compra_fecha,
    }));

  if (entrada.length === 0) return null;

  const r = analizarCartera(entrada, hoyIso);

  return (
    <section className="space-y-2.5">
      <h2 className="text-[15px] font-bold">Rendimiento</h2>

      <Card className="p-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-medium leading-tight text-muted-foreground">
              Retorno total (ROI)
            </p>
            <p className="mt-0.5 text-xl font-extrabold">
              <Pct valor={r.roiPct} />
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium leading-tight text-muted-foreground">
              Ganancia no realizada
            </p>
            <Money
              monto={r.gananciaAbsoluta.toFixed(2)}
              decimales={false}
              className={cn(
                "mt-0.5 block text-xl font-extrabold",
                r.gananciaAbsoluta >= 0 ? "text-positive" : "text-negative",
              )}
            />
          </div>
        </div>

        <div className="mt-4 border-t border-border pt-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="min-w-0 text-[11px] font-medium leading-tight text-muted-foreground">
              Concentración de la cartera
            </p>
            <p className="shrink-0 text-sm font-bold">{r.concentracionPct.toFixed(0)}%</p>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
            {r.concentracionPct >= 60
              ? "Buena parte del capital depende de un solo activo."
              : r.concentracionPct >= 30
                ? "Concentración moderada."
                : "Cartera bien repartida."}
          </p>
        </div>
      </Card>

      <Card className="p-4">
        <p className="mb-3 text-[11px] font-medium text-muted-foreground">
          Distribución por clase de activo
        </p>
        <div className="space-y-2.5">
          {r.porClase.map((c) => (
            <div key={c.clase}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-[13px] font-semibold">
                  {NOMBRE_CLASE[c.clase] ?? c.clase}
                </span>
                <span className="shrink-0 text-[13px] font-bold tabular-nums">
                  {c.pesoPct.toFixed(1)}%
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${Math.min(100, c.pesoPct)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-4">
        <p className="mb-3 text-[11px] font-medium text-muted-foreground">
          Rendimiento por posición
        </p>
        <div className="space-y-3">
          {r.posiciones.map((p) => (
            <div key={p.activoId} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-[13px] font-semibold">{p.nombre}</span>
              <span className="shrink-0 text-[13px] font-bold tabular-nums">
                <Pct valor={p.roiPct} />
              </span>
            </div>
          ))}
        </div>
      </Card>
    </section>
  );
}
