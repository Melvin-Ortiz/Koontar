"use client";

import { CalendarDays, ChevronDown, Pencil } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon";
import { Money } from "@/components/ui/money";
import { cn } from "@/lib/utils";
import { presupuesto, gastoHormiga } from "@/lib/demo-data";

/**
 * Presupuesto — calibrado contra el prototipo: tarjeta de total con barra y
 * disponible, luego "Por categorías" con barra del color de cada categoría y
 * porcentaje. El semáforo (verde <80, ámbar 80-100, rojo >100) colorea el %.
 */
export default function PresupuestoPage() {
  const pctTotal = Math.round((presupuesto.gastado / presupuesto.total) * 100);
  const disponible = presupuesto.total - presupuesto.gastado;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Presupuesto</h1>
        <button
          type="button"
          className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-2 text-[13px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <CalendarDays className="size-4" />
          {presupuesto.periodo}
          <ChevronDown className="size-4" />
        </button>
      </div>

      {/* Total del mes */}
      <Card className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Presupuesto total</p>
            <Money monto={presupuesto.total} decimales={false} className="text-xl font-extrabold sm:text-2xl" />
          </div>
          <div className="text-right">
            <p className="text-xs font-medium text-muted-foreground">Gastado</p>
            <Money monto={presupuesto.gastado} decimales={false} className="text-xl font-extrabold text-negative sm:text-2xl" />
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-positive transition-[width] duration-500"
              style={{ width: `${Math.min(100, pctTotal)}%` }}
            />
          </div>
          <span className="tabular shrink-0 text-sm font-bold">{pctTotal}%</span>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
          <p className="text-sm text-muted-foreground">Disponible</p>
          <Money monto={disponible} decimales={false} className="text-base text-primary" />
        </div>
      </Card>

      {/* Por categorías */}
      <Card className="p-4 sm:p-5">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-[15px] font-bold">Por categorías</h2>
          <button
            type="button"
            className="flex items-center gap-1 text-[13px] font-semibold text-primary hover:text-primary-hover"
          >
            <Pencil className="size-3.5" /> Editar
          </button>
        </div>

        <div className="divide-y divide-border">
          {presupuesto.lineas.map((l) => {
            const pct = Math.round((l.gastado / l.presupuestado) * 100);
            const excedido = pct > 100;
            const alerta = pct >= 80 && pct <= 100;
            return (
              <div key={l.id} className="flex items-center gap-3 py-3">
                <IconTile name={l.icono} color={l.color} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-semibold">{l.categoria}</p>
                    <span
                      className={cn(
                        "tabular shrink-0 text-xs font-bold",
                        excedido ? "text-negative" : alerta ? "text-caution" : "text-muted-foreground",
                      )}
                    >
                      {pct}%
                    </span>
                  </div>
                  <p className="tabular mt-0.5 text-xs text-muted-foreground">
                    <Money monto={l.gastado} decimales={false} className="text-xs font-semibold text-foreground" />{" "}
                    de{" "}
                    <Money monto={l.presupuestado} decimales={false} className="text-xs font-medium text-muted-foreground" />
                  </p>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full transition-[width] duration-500"
                      style={{
                        width: `${Math.min(100, pct)}%`,
                        background: excedido ? "var(--negative)" : `var(--${l.color})`,
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Insight de gasto hormiga (5.1.3) */}
      <Card className="flex items-center gap-3.5 border-caution/30 bg-caution-subtle p-4">
        <span className="text-2xl">🐜</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">Gasto hormiga del mes</p>
          <p className="text-[13px] leading-snug text-foreground/75">
            <Money monto={gastoHormiga.mes} decimales={false} className="text-[13px] font-bold" /> en pequeños
            gastos ({gastoHormiga.topCategorias.join(", ")}). Al año serían{" "}
            <Money monto={gastoHormiga.mes * 12} decimales={false} className="text-[13px] font-bold" />.
          </p>
        </div>
      </Card>
    </div>
  );
}
