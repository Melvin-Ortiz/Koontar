"use client";

import { useState } from "react";
import { CalendarDays, Plus, CircleDollarSign, ArrowUpRight, ArrowDownLeft, ShieldCheck, ChevronDown, ChevronUp } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { formatFecha } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Objetivo, Aporte } from "@/lib/demo-data";

function AporteFila({ aporte, esAvanzado }: { aporte: Aporte; esAvanzado: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const isRetiro = aporte.tipo === "retiro";

  const iconColor = isRetiro ? "bg-negative-subtle text-negative" : "bg-positive-subtle text-positive";
  const labelText = isRetiro
    ? "Retiro por emergencia"
    : aporte.tipo === "mensual"
      ? "Aporte programado"
      : "Aporte extraordinario";

  return (
    <div className="border-b border-border/50 py-3 last:border-0">
      <div
        className={cn(
          "flex items-center gap-3",
          esAvanzado ? "cursor-pointer select-none" : ""
        )}
        onClick={() => esAvanzado && setIsOpen(!isOpen)}
      >
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", iconColor)}>
          {isRetiro ? <ArrowDownLeft className="size-4" /> : <CircleDollarSign className="size-4" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold capitalize truncate">{labelText}</p>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <CalendarDays className="size-3" />
                {formatFecha(aporte.fecha, true)}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className={cn("text-sm font-bold whitespace-nowrap", isRetiro ? "text-negative" : "text-positive")}>
                {isRetiro ? "- " : "+ "}
                <Money
                  monto={Math.abs(aporte.monto)}
                  decimales={false}
                  className="inline text-sm font-bold"
                />
              </span>
              {esAvanzado && (
                <span className="text-muted-foreground p-0.5">
                  {isOpen ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                </span>
              )}
            </div>
          </div>
          {aporte.nota && !isOpen && (
            <p className="mt-0.5 text-xs text-muted-foreground truncate">{aporte.nota}</p>
          )}
        </div>
      </div>

      {esAvanzado && isOpen && (
        <div className="grid grid-cols-2 gap-y-3 text-xs border-t border-border/40 mt-3 pt-3 pl-12 animate-in fade-in slide-in-from-top-1 duration-200">
          <div>
            <span className="text-[10px] text-muted-foreground block font-medium">Cuenta vinculada</span>
            <span className="font-semibold text-foreground">{aporte.cuenta || "Cuenta de Ahorros"}</span>
          </div>
          <div>
            <span className="text-[10px] text-muted-foreground block font-medium">Método de pago</span>
            <span className="font-semibold text-foreground">{aporte.metodoPago || "Manual / Depósito"}</span>
          </div>
          {aporte.nota && (
            <div className="col-span-2">
              <span className="text-[10px] text-muted-foreground block font-medium">Nota / Concepto</span>
              <p className="font-medium text-foreground leading-relaxed mt-0.5">{aporte.nota}</p>
            </div>
          )}
          <div className="col-span-2">
            <span className="text-[10px] text-muted-foreground block font-medium">Estado</span>
            <span className="inline-flex items-center gap-1 font-bold text-positive mt-1">
              <ShieldCheck className="size-3.5" /> Conciliado
            </span>
          </div>
        </div>
      )}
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
            Balance neto de aportes ({aportes.length} movimientos)
          </span>
          <Money
            monto={total}
            decimales={false}
            className={cn("text-sm font-extrabold", total >= 0 ? "text-positive" : "text-negative")}
          />
        </Card>
      )}

      {/* Lista */}
      {mostrar.length > 0 ? (
        <Card className="divide-y-0 p-3">
          {mostrar.map((a) => (
            <AporteFila key={a.id} aporte={a} esAvanzado={esAvanzado} />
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
