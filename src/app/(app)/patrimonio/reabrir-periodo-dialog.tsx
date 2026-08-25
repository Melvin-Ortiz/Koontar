"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Unlock, Loader2, AlertTriangle } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger, SheetClose } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/select";
import { reabrirPeriodoAction } from "@/lib/queries/cierre";

/**
 * Reapertura de un periodo cerrado (§5.19) -- fricción consciente: confirmar
 * explícitamente lo que implica (movimientos vuelven a ser editables/
 * anulables, el snapshot guardado no cambia hasta que se recierre) y un
 * motivo opcional, en vez de un toggle de un clic.
 */
export function ReabrirPeriodoDialog({ periodoId, etiqueta }: { periodoId: string; etiqueta: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function confirmar() {
    setError(null);
    startTransition(async () => {
      const res = await reabrirPeriodoAction(periodoId, motivo || undefined);
      if (res.ok) {
        setOpen(false);
        setMotivo("");
        router.refresh();
      } else {
        setError(res.error);
      }
    });
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label={`Reabrir ${etiqueta}`}
        className="flex h-7 shrink-0 items-center gap-1 rounded-full border border-border bg-card px-2.5 text-[11px] font-bold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Unlock className="size-3" />
        Reabrir
      </SheetTrigger>
      <SheetContent title={`Reabrir ${etiqueta}`} description="Vuelve a permitir editar o anular movimientos de este periodo">
        <div className="space-y-4 pb-2">
          <div className="flex items-start gap-2 rounded-xl border border-primary/20 bg-primary-subtle/40 px-3.5 py-2.5 text-xs leading-relaxed text-foreground">
            <AlertTriangle className="size-4 shrink-0 text-primary" />
            <span>
              Los movimientos de {etiqueta} volverán a ser editables/anulables. El patrimonio y los KPIs ya guardados
              de este cierre <strong>no cambian</strong> hasta que vuelvas a cerrar el mes -- si lo haces, el snapshot
              anterior se anula (no se borra) y se reemplaza por uno nuevo.
            </span>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Motivo (opcional)
            </span>
            <Textarea
              placeholder="Ej: faltó registrar un gasto de esa fecha"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
          </label>

          {error && (
            <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-2.5 text-sm font-semibold text-destructive">
              {error}
            </p>
          )}

          <Button onClick={confirmar} disabled={isPending} className="h-12 w-full gap-2 font-bold">
            {isPending ? <Loader2 className="size-4 animate-spin" /> : <Unlock className="size-4" />}
            {isPending ? "Reabriendo…" : `Confirmar reapertura de ${etiqueta}`}
          </Button>
          <SheetClose className="w-full text-center text-xs font-semibold text-muted-foreground hover:text-foreground">
            Cancelar
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}
