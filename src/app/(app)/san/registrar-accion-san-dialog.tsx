"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, HandCoins, PiggyBank } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { registrarCuotaSanAction, registrarCobroPozoSanAction } from "@/lib/queries/san";
import type { CuentaDB } from "@/lib/queries/cuentas";

interface Props {
  sanId: string;
  tipo: "cuota" | "pozo";
  montoSugerido: string;
  cuentas: CuentaDB[];
}

/** Sheet compacto para registrar el pago de una cuota o el cobro del pozo. */
export function RegistrarAccionSanDialog({ sanId, tipo, montoSugerido, cuentas }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [cuentaId, setCuentaId] = useState(cuentas[0]?.id ?? "");
  const [monto, setMonto] = useState(montoSugerido);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const esCuota = tipo === "cuota";
  const titulo = esCuota ? "Registrar cuota" : "Registrar cobro del pozo";
  const Icon = esCuota ? HandCoins : PiggyBank;

  function guardar() {
    if (!cuentaId) return setError("Selecciona una cuenta.");
    if (!monto) return setError("Ingresa un monto.");
    setError(null);
    startTransition(async () => {
      const result = esCuota
        ? await registrarCuotaSanAction(sanId, cuentaId, monto)
        : await registrarCobroPozoSanAction(sanId, cuentaId, monto);
      if ("ok" in result && result.ok) {
        setOpen(false);
        router.refresh();
      } else {
        setError("error" in result ? result.error ?? "No se pudo registrar." : "No se pudo registrar.");
      }
    });
  }

  if (cuentas.length === 0) return null;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        className="flex items-center gap-1 rounded-lg bg-muted/60 px-2.5 py-1.5 text-[11px] font-bold text-foreground transition-colors hover:bg-muted"
      >
        <Icon className="size-3.5" />
        {esCuota ? "Registrar cuota" : "Registrar cobro"}
      </SheetTrigger>
      <SheetContent title={titulo}>
        <div className="space-y-4 pb-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              {esCuota ? "Cuenta de origen" : "Cuenta de destino"}
            </span>
            <select
              value={cuentaId}
              onChange={(e) => setCuentaId(e.target.value)}
              className="h-11 rounded-xl border border-input bg-card px-3 text-sm font-semibold"
            >
              {cuentas.map((c) => (
                <option key={c.id} value={c.id}>{c.nombre}</option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Monto</span>
            <Input
              inputMode="decimal"
              value={monto}
              onChange={(e) => setMonto(e.target.value.replace(/[^0-9.]/g, ""))}
              className="h-11"
            />
          </label>

          {error && (
            <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-2.5 text-sm font-semibold text-destructive">
              {error}
            </p>
          )}

          <Button onClick={guardar} disabled={isPending} className="h-12 w-full gap-2 font-bold">
            {isPending ? <Loader2 className="size-4 animate-spin" /> : <Icon className="size-4" />}
            {isPending ? "Guardando…" : "Confirmar"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
