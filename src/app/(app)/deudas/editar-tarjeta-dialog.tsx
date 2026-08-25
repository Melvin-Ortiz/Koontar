"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Loader2, CreditCard } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { editarTarjetaAction } from "./actions";
import type { TarjetaDB } from "@/lib/queries/tarjetas";

const REDES = [
  { valor: "visa", etiqueta: "Visa" },
  { valor: "mastercard", etiqueta: "Mastercard" },
  { valor: "amex", etiqueta: "American Express" },
  { valor: "otro", etiqueta: "Otra" },
] as const;

/**
 * Edición de tarjeta ya creada. Sin restricciones de "cuotas pagadas" -- una
 * tarjeta es crédito revolvente, no tiene tabla de amortización que invalidar.
 */
export function EditarTarjetaDialog({ tarjeta }: { tarjeta: TarjetaDB }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [emisor, setEmisor] = useState(tarjeta.emisor);
  const [alias, setAlias] = useState(tarjeta.alias ?? "");
  const [red, setRed] = useState<string>(tarjeta.red ?? "visa");
  const [limiteCredito, setLimiteCredito] = useState(tarjeta.limite_credito);
  const [diaCorte, setDiaCorte] = useState(String(tarjeta.dia_corte));
  const [diaPago, setDiaPago] = useState(String(tarjeta.dia_pago));
  const [pctCapital, setPctCapital] = useState(tarjeta.formula_minimo_pct_capital);
  const [cargoFijo, setCargoFijo] = useState(tarjeta.formula_minimo_cargo_fijo);
  const [incluyeInteres, setIncluyeInteres] = useState(tarjeta.formula_minimo_incluye_interes);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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
      const result = await editarTarjetaAction({
        id: tarjeta.id,
        emisor: emisor.trim(),
        alias: alias.trim() || undefined,
        red,
        limiteCredito,
        diaCorte,
        diaPago,
        formulaMinimoPctCapital: pctCapital || undefined,
        formulaMinimoCargoFijo: cargoFijo || undefined,
        formulaMinimoIncluyeInteres: incluyeInteres,
      });
      if (result.ok) {
        setOpen(false);
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label={`Editar ${tarjeta.alias ?? tarjeta.emisor}`}
        className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Pencil className="size-3.5" />
      </SheetTrigger>
      <SheetContent title="Editar tarjeta" description="Actualiza el emisor, límite, ciclo o fórmula de mínimo">
        <div className="space-y-4 pb-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Banco emisor</span>
            <Input value={emisor} onChange={(e) => setEmisor(e.target.value)} className="h-11" />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Alias (opcional)</span>
            <Input value={alias} onChange={(e) => setAlias(e.target.value)} className="h-11" />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Red</span>
            <Select value={red} onChange={(e) => setRed(e.target.value)}>
              {REDES.map((r) => (
                <option key={r.valor} value={r.valor}>{r.etiqueta}</option>
              ))}
            </Select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Límite de crédito</span>
            <Input
              inputMode="decimal"
              value={limiteCredito}
              onChange={(e) => setLimiteCredito(e.target.value.replace(/[^0-9.]/g, ""))}
              className="h-11"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Día de corte</span>
              <Input
                inputMode="numeric"
                value={diaCorte}
                onChange={(e) => setDiaCorte(e.target.value.replace(/[^0-9]/g, "").slice(0, 2))}
                className="h-11"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Día de pago</span>
              <Input
                inputMode="numeric"
                value={diaPago}
                onChange={(e) => setDiaPago(e.target.value.replace(/[^0-9]/g, "").slice(0, 2))}
                className="h-11"
              />
            </label>
          </div>

          <div className="space-y-2 rounded-xl border border-border p-3">
            <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Fórmula de pago mínimo</p>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold text-muted-foreground">% del capital</span>
                <Input
                  inputMode="decimal"
                  value={pctCapital}
                  onChange={(e) => setPctCapital(e.target.value.replace(/[^0-9.]/g, ""))}
                  className="h-10"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold text-muted-foreground">Cargo fijo</span>
                <Input
                  inputMode="decimal"
                  value={cargoFijo}
                  onChange={(e) => setCargoFijo(e.target.value.replace(/[^0-9.]/g, ""))}
                  className="h-10"
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
              <input
                type="checkbox"
                checked={incluyeInteres}
                onChange={(e) => setIncluyeInteres(e.target.checked)}
                className="size-4 rounded border-input"
              />
              El mínimo incluye el interés del periodo
            </label>
          </div>

          {error && (
            <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-2.5 text-sm font-semibold text-destructive">
              {error}
            </p>
          )}

          <Button onClick={guardar} disabled={isPending} className="h-12 w-full gap-2 font-bold">
            {isPending ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />}
            {isPending ? "Guardando…" : "Guardar cambios"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
