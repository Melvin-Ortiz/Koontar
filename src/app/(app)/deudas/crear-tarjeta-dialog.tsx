"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, Loader2, Plus } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { crearTarjeta } from "./actions";

const REDES = [
  { valor: "visa", etiqueta: "Visa" },
  { valor: "mastercard", etiqueta: "Mastercard" },
  { valor: "amex", etiqueta: "American Express" },
  { valor: "otro", etiqueta: "Otra" },
] as const;

/**
 * Diálogo de creación de tarjeta de crédito -- antes de esto no existía
 * ninguna forma de registrar una tarjeta: crea la deuda revolvente (tipo
 * tarjeta_credito) y su fila en tarjetas_credito en una sola acción.
 */
export function CrearTarjetaDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [emisor, setEmisor] = useState("");
  const [alias, setAlias] = useState("");
  const [red, setRed] = useState<string>("visa");
  const [limiteCredito, setLimiteCredito] = useState("");
  const [diaCorte, setDiaCorte] = useState("");
  const [diaPago, setDiaPago] = useState("");
  const [saldoInicial, setSaldoInicial] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function resetear() {
    setEmisor("");
    setAlias("");
    setRed("visa");
    setLimiteCredito("");
    setDiaCorte("");
    setDiaPago("");
    setSaldoInicial("");
    setError(null);
  }

  function guardar() {
    if (!emisor.trim()) {
      setError("Ingresa el banco emisor.");
      return;
    }
    if (!limiteCredito) {
      setError("Ingresa el límite de crédito.");
      return;
    }
    if (!diaCorte || !diaPago) {
      setError("Ingresa el día de corte y el día de pago.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await crearTarjeta({
        emisor: emisor.trim(),
        alias: alias.trim() || undefined,
        red,
        limiteCredito,
        diaCorte,
        diaPago,
        saldoInicial: saldoInicial || undefined,
      });
      if (result.ok) {
        setOpen(false);
        resetear();
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) resetear();
      }}
    >
      <SheetTrigger className="flex h-9 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-bold text-primary-foreground shadow-sm transition-all hover:bg-primary-hover">
        <Plus className="size-4" />
        Añadir tarjeta
      </SheetTrigger>
      <SheetContent title="Añadir tarjeta de crédito" description="Registra el emisor, límite y ciclo de corte/pago">
        <div className="space-y-4 pb-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Banco emisor
            </span>
            <Input
              placeholder="Ej: Banco Popular Dominicano"
              value={emisor}
              onChange={(e) => setEmisor(e.target.value)}
              className="h-11"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Alias (opcional)
            </span>
            <Input
              placeholder="Ej: Popular Platinum"
              value={alias}
              onChange={(e) => setAlias(e.target.value)}
              className="h-11"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Red
            </span>
            <Select value={red} onChange={(e) => setRed(e.target.value)}>
              {REDES.map((r) => (
                <option key={r.valor} value={r.valor}>
                  {r.etiqueta}
                </option>
              ))}
            </Select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Límite de crédito
            </span>
            <Input
              inputMode="decimal"
              placeholder="0.00"
              value={limiteCredito}
              onChange={(e) => setLimiteCredito(e.target.value.replace(/[^0-9.]/g, ""))}
              className="h-11"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
                Día de corte
              </span>
              <Input
                inputMode="numeric"
                placeholder="1-31"
                value={diaCorte}
                onChange={(e) => setDiaCorte(e.target.value.replace(/[^0-9]/g, "").slice(0, 2))}
                className="h-11"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
                Día de pago
              </span>
              <Input
                inputMode="numeric"
                placeholder="1-31"
                value={diaPago}
                onChange={(e) => setDiaPago(e.target.value.replace(/[^0-9]/g, "").slice(0, 2))}
                className="h-11"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Saldo actual (opcional -- si ya la traes con consumo)
            </span>
            <Input
              inputMode="decimal"
              placeholder="0.00"
              value={saldoInicial}
              onChange={(e) => setSaldoInicial(e.target.value.replace(/[^0-9.]/g, ""))}
              className="h-11"
            />
          </label>

          {error && (
            <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-2.5 text-sm font-semibold text-destructive">
              {error}
            </p>
          )}

          <Button onClick={guardar} disabled={isPending} className="h-12 w-full gap-2 font-bold">
            {isPending ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />}
            {isPending ? "Creando…" : "Crear tarjeta"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
