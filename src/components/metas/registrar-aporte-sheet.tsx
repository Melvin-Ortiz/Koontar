"use client";

import { useState } from "react";
import { Save, Wallet, CircleDollarSign } from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input, Field } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Objetivo } from "@/lib/demo-data";
import type { CuentaDB } from "@/lib/queries/cuentas";

/**
 * Registra un aporte a la meta -- se guarda como una transferencia_interna
 * real hacia el bolsillo de la meta (registrarAporteAction).
 */
export function RegistrarAporteSheet({
  meta,
  open,
  onOpenChange,
  cuentas,
  onRegistrar,
}: {
  meta: Objetivo;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  cuentas: CuentaDB[];
  onRegistrar?: (aporte: { monto: string; cuentaOrigenId: string }) => void;
}) {
  const [monto, setMonto] = useState("");
  const [cuentaOrigenId, setCuentaOrigenId] = useState(cuentas[0]?.id ?? "");

  const montoValido = /^\d*\.?\d+$/.test(monto);

  const guardar = () => {
    if (!montoValido || !cuentaOrigenId) return;
    onRegistrar?.({ monto, cuentaOrigenId });
  };

  if (cuentas.length === 0) return null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title="Registrar aporte"
        description={`Aportando a la meta: ${meta.nombre}`}
        size="lg"
      >
        <div className="space-y-4 pb-2">
          {/* Info principal */}
          <section className="rounded-2xl border border-border/80 bg-muted/60 p-4 shadow-sm space-y-4">
            <div className="flex items-center gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-subtle text-primary">
                <CircleDollarSign className="size-4" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Monto del aporte
                </p>
                <p className="text-[10px] font-semibold text-muted-foreground">
                  Este aporte se registrará también como un movimiento
                </p>
              </div>
            </div>

            <Field label="Monto *">
              <div className="relative group">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-extrabold text-muted-foreground/70">
                  RD$
                </span>
                <Input
                  inputMode="decimal"
                  placeholder="0.00"
                  value={monto}
                  onChange={(e) =>
                    setMonto(e.target.value.replace(/[^0-9.]/g, ""))
                  }
                  className={cn(
                    "h-11 tabular font-extrabold text-base bg-card/60 pl-12",
                    "focus:border-primary focus:bg-card focus:ring-4 focus:ring-primary/10",
                  )}
                />
              </div>
            </Field>
          </section>

          {/* Origen de los fondos */}
          <section className="rounded-2xl border border-border/80 bg-muted/60 p-4 shadow-sm space-y-4">
            <h3 className="text-xs font-extrabold tracking-wider uppercase text-primary/95">
              Origen de los fondos
            </h3>

            <Field label="Cuenta de origen *">
              <div className="relative">
                <Wallet className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-blue-500" />
                <select
                  value={cuentaOrigenId}
                  onChange={(e) => setCuentaOrigenId(e.target.value)}
                  className="h-11 w-full appearance-none rounded-xl border border-input/80 bg-card/60 pl-10 pr-10 text-sm font-bold focus:border-primary focus:ring-4 focus:ring-primary/10 focus-visible:outline-none"
                >
                  {cuentas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </div>
            </Field>
          </section>

          {/* Acciones */}
          <div className="grid grid-cols-[2fr_3fr] gap-3 pb-1 pt-2">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-12 text-xs font-extrabold tracking-wider uppercase rounded-xl border-border/80"
            >
              Cancelar
            </Button>
            <Button
              disabled={!montoValido || !cuentaOrigenId}
              onClick={guardar}
              className="h-12 gap-2 text-xs font-extrabold tracking-wider uppercase rounded-xl shadow-md transition-all"
            >
              <Save className="size-4 shrink-0" />
              Guardar aporte
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
