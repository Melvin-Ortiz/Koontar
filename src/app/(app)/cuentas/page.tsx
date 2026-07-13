"use client";

import { Plus, CreditCard } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon";
import { Money } from "@/components/ui/money";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { cuentas, tarjetas } from "@/lib/demo-data";

/**
 * Cuentas — lista con tiles de color, máscara y saldo; bolsillos aparte;
 * tarjetas de crédito con límite/disponible y barra de utilización
 * (semáforo 5.5.4: verde <30, ámbar 30-50, rojo >50).
 */
export default function CuentasPage() {
  const principales = cuentas.filter((c) => !c.esBolsillo);
  const bolsillos = cuentas.filter((c) => c.esBolsillo);
  const liquidezDOP = principales
    .filter((c) => c.moneda === "DOP")
    .reduce((s, c) => s + c.saldo, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Cuentas</h1>
        <button
          type="button"
          aria-label="Agregar cuenta"
          className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-colors hover:bg-primary-hover"
        >
          <Plus className="size-5" />
        </button>
      </div>

      {/* Liquidez */}
      <section className="navy-surface rounded-2xl p-5 shadow-md">
        <p className="text-sm font-medium text-navy-muted">Liquidez total (DOP)</p>
        <Money monto={liquidezDOP} decimales={false} className="mt-1 block text-3xl font-extrabold" />
        <p className="mt-1 text-xs text-navy-muted">
          {principales.length} cuentas · {tarjetas.length} tarjetas · {bolsillos.length} bolsillo
        </p>
      </section>

      {/* Cuentas */}
      <section className="space-y-2.5">
        <h2 className="text-[15px] font-bold">Cuentas y efectivo</h2>
        <Card className="divide-y divide-border p-0">
          {principales.map((c) => (
            <div key={c.id} className="flex items-center gap-3 px-4 py-3">
              <IconTile name={c.icono} color={c.color} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-sm font-semibold">{c.nombre}</p>
                  {c.moneda !== "DOP" && <Badge variant="outline" size="sm">{c.moneda}</Badge>}
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {c.banco ?? "Efectivo"}
                  {c.mascara && <span className="tracking-widest"> · •••• {c.mascara}</span>}
                </p>
              </div>
              <Money monto={c.saldo} moneda={c.moneda} className="shrink-0 text-sm" />
            </div>
          ))}
        </Card>
      </section>

      {/* Bolsillos */}
      <section className="space-y-2.5">
        <h2 className="text-[15px] font-bold">Bolsillos</h2>
        <Card className="divide-y divide-border p-0">
          {bolsillos.map((c) => (
            <div key={c.id} className="flex items-center gap-3 px-4 py-3">
              <IconTile name={c.icono} color={c.color} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{c.nombre}</p>
                <p className="truncate text-xs text-muted-foreground">
                  Bolsillo virtual · {c.banco}
                </p>
              </div>
              <Money monto={c.saldo} moneda={c.moneda} className="shrink-0 text-sm" />
            </div>
          ))}
        </Card>
      </section>

      {/* Tarjetas de crédito */}
      <section className="space-y-2.5">
        <h2 className="text-[15px] font-bold">Tarjetas de crédito</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {tarjetas.map((t) => {
            const util = Math.round((t.saldo / t.limite) * 100);
            const disponible = t.limite - t.saldo;
            const color =
              util > 50 ? "var(--negative)" : util >= 30 ? "var(--caution)" : "var(--positive)";
            return (
              <Card key={t.id} className="p-4">
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-9 w-12 shrink-0 items-center justify-center rounded-lg text-white"
                    style={{ background: `var(--${t.color})` }}
                  >
                    <CreditCard className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{t.alias}</p>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">
                      {t.emisor} · {t.red}
                    </p>
                  </div>
                  <span className="tabular shrink-0 text-sm font-extrabold" style={{ color }}>
                    {util}%
                  </span>
                </div>

                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full transition-[width] duration-500"
                    style={{ width: `${Math.min(100, util)}%`, background: color }}
                  />
                </div>

                <div className="mt-2.5 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    Límite:{" "}
                    <Money monto={t.limite} decimales={false} className="text-xs font-semibold text-foreground" />
                  </span>
                  <span className="text-muted-foreground">
                    Disponible:{" "}
                    <Money monto={disponible} decimales={false} className="text-xs font-semibold text-positive" />
                  </span>
                </div>
                <p className="mt-2 border-t border-border pt-2 text-[11px] text-muted-foreground">
                  Corta en {t.diasHastaCorte} días · paga el día {t.diaPago}
                </p>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
