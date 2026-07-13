"use client";

import { Plus, CreditCard } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { cn } from "@/lib/utils";
import { deudas, tarjetas, resumenDeudas } from "@/lib/demo-data";

/**
 * Deudas — calibrada contra el prototipo: resumen (deuda total + utilización),
 * tarjetas de crédito con límite/disponible/% y préstamos con cuota mensual y
 * progreso pagado. El comparador de estrategias (5.4.4) llega en Fase 5.
 */
export default function DeudasPage() {
  const utilColor =
    resumenDeudas.utilizacionCredito > 50
      ? "text-negative"
      : resumenDeudas.utilizacionCredito >= 30
        ? "text-caution"
        : "text-positive";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Deudas</h1>
        <button
          type="button"
          aria-label="Registrar deuda"
          className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-colors hover:bg-primary-hover"
        >
          <Plus className="size-5" />
        </button>
      </div>

      {/* Resumen */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Deuda total</p>
          <Money monto={resumenDeudas.total} decimales={false} className="mt-1 block text-xl font-extrabold sm:text-2xl" />
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Utilización de crédito</p>
          <p className={cn("tabular mt-1 text-xl font-extrabold sm:text-2xl", utilColor)}>
            {resumenDeudas.utilizacionCredito}%
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-caution"
              style={{ width: `${Math.min(100, resumenDeudas.utilizacionCredito)}%` }}
            />
          </div>
        </Card>
      </div>

      {/* Tarjetas de crédito */}
      <section className="space-y-2.5">
        <h2 className="text-[15px] font-bold">Tarjetas de crédito</h2>
        <Card className="divide-y divide-border p-0">
          {tarjetas.map((t) => {
            const util = Math.round((t.saldo / t.limite) * 100);
            const color =
              util > 50 ? "var(--negative)" : util >= 30 ? "var(--caution)" : "var(--positive)";
            return (
              <div key={t.id} className="px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-8 w-11 shrink-0 items-center justify-center rounded-md text-white"
                    style={{ background: `var(--${t.color})` }}
                  >
                    <CreditCard className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{t.alias}</p>
                    <p className="tabular text-xs text-muted-foreground">
                      Límite:{" "}
                      <Money monto={t.limite} decimales={false} className="text-xs font-medium text-muted-foreground" />{" "}
                      · Disponible:{" "}
                      <Money monto={t.limite - t.saldo} decimales={false} className="text-xs font-semibold text-foreground" />
                    </p>
                  </div>
                  <span className="tabular shrink-0 text-sm font-extrabold" style={{ color }}>
                    {util}%
                  </span>
                </div>
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full transition-[width] duration-500"
                    style={{ width: `${Math.min(100, util)}%`, background: color }}
                  />
                </div>
              </div>
            );
          })}
        </Card>
      </section>

      {/* Préstamos */}
      <section className="space-y-2.5">
        <h2 className="text-[15px] font-bold">Préstamos</h2>
        <Card className="divide-y divide-border p-0">
          {deudas.map((d) => {
            const pagadoPct = Math.round(((d.original - d.saldo) / d.original) * 100);
            return (
              <div key={d.id} className="px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{d.nombre}</p>
                    <p className="text-xs text-muted-foreground">
                      {d.acreedor} · TEA {d.tasaAnual}%
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <Money monto={d.saldo} decimales={false} className="block text-sm font-extrabold" />
                    <p className="text-[11px] text-muted-foreground">saldo pendiente</p>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-500"
                      style={{ width: `${pagadoPct}%` }}
                    />
                  </div>
                  <span className="tabular shrink-0 text-[11px] font-bold text-muted-foreground">
                    {pagadoPct}% pagado
                  </span>
                </div>

                {d.cuota && (
                  <p className="tabular mt-2 text-xs text-muted-foreground">
                    Cuota mensual:{" "}
                    <Money monto={d.cuota} decimales={false} className="text-xs font-semibold text-foreground" />
                    {d.cuotasRestantes && ` · ${d.cuotasRestantes} cuotas restantes`}
                  </p>
                )}
              </div>
            );
          })}
        </Card>
      </section>
    </div>
  );
}
