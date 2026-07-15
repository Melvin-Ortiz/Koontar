"use client";

import { CalendarDays, Plus, CircleDollarSign } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Money } from "@/components/ui/money";
import { formatFecha } from "@/lib/format";
import type { Objetivo, Aporte } from "@/lib/demo-data";

function AporteFila({ aporte }: { aporte: Aporte }) {
  return (
    <div className="flex items-center gap-3 border-b border-border/50 py-3 last:border-0">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-positive-subtle text-positive">
        <CircleDollarSign className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold capitalize">
              Aporte {aporte.tipo}
            </p>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <CalendarDays className="size-3" />
              {formatFecha(aporte.fecha, true)}
            </p>
          </div>
          <Money
            monto={aporte.monto}
            decimales={false}
            className="shrink-0 text-sm font-bold text-positive"
          />
        </div>
        {aporte.nota && (
          <p className="mt-0.5 text-xs text-muted-foreground">{aporte.nota}</p>
        )}
      </div>
    </div>
  );
}

/**
 * Sección/tab de aportes del detalle de meta.
 * Normal: muestra últimos 3 aportes con "Ver todos".
 * Avanzado: todos los aportes con totales.
 */
export function MetaDetailAportes({
  meta,
  esAvanzado,
  onRegistrar,
}: {
  meta: Objetivo;
  esAvanzado: boolean;
  onRegistrar?: () => void;
}) {
  const aportes = meta.aportes ?? [];
  const total = aportes.reduce((s, a) => s + a.monto, 0);
  const mostrar = esAvanzado ? aportes : aportes.slice(0, 3);

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold">
          {esAvanzado ? "Historial de aportes" : "Últimos aportes"}
        </h3>
        {!esAvanzado && aportes.length > 3 && (
          <button
            type="button"
            className="text-xs font-semibold text-positive hover:underline"
          >
            Ver todos
          </button>
        )}
      </div>

      {/* Totales (solo avanzado) */}
      {esAvanzado && aportes.length > 0 && (
        <Card className="flex items-center justify-between p-3">
          <span className="text-xs font-semibold text-muted-foreground">
            Total aportado ({aportes.length} aportes)
          </span>
          <Money monto={total} decimales={false} className="text-sm font-bold text-positive" />
        </Card>
      )}

      {/* Lista */}
      {mostrar.length > 0 ? (
        <Card className="divide-y-0 p-3">
          {mostrar.map((a) => (
            <AporteFila key={a.id} aporte={a} />
          ))}
        </Card>
      ) : (
        <Card className="p-8 text-center">
          <p className="text-sm text-muted-foreground">
            Aún no hay aportes registrados.
          </p>
        </Card>
      )}

      {/* Botón registrar aporte */}
      {onRegistrar && (
        <button
          type="button"
          onClick={onRegistrar}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-positive/40 bg-positive-subtle py-3 text-sm font-semibold text-positive transition-colors hover:border-positive hover:bg-positive/10"
        >
          <Plus className="size-4" />
          Registrar aporte
        </button>
      )}
    </div>
  );
}
