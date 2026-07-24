"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Loader2, Wallet, Banknote, Smartphone, Shield, Landmark } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { crearCuenta } from "./actions";
import type { MonedaDB } from "@/lib/queries/monedas";

const TIPOS = [
  { valor: "bancaria", etiqueta: "Cuenta bancaria", icon: Landmark },
  { valor: "efectivo", etiqueta: "Efectivo", icon: Banknote },
  { valor: "billetera_digital", etiqueta: "Billetera digital", icon: Smartphone },
] as const;

/**
 * Diálogo para crear la primera (o siguiente) cuenta del espacio. Sin esto no
 * había ninguna forma de agregar cuentas desde la interfaz -- crearCuenta()
 * existía pero ningún componente la invocaba.
 *
 * `monedasDB` habilita el selector de moneda -- antes el campo `monedaId`
 * existía en el schema/acción pero ningún formulario lo ofrecía, así que
 * toda cuenta nacía en la moneda base del espacio sin poder elegir otra
 * (auditoría, "🔍 no verificado").
 */
export function CrearCuentaDialog({ monedasDB }: { monedasDB: MonedaDB[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState<string>("bancaria");
  const [monedaId, setMonedaId] = useState("");
  const [saldoInicial, setSaldoInicial] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function resetear() {
    setNombre("");
    setTipo("bancaria");
    setMonedaId("");
    setSaldoInicial("");
    setError(null);
  }

  function guardar() {
    if (!nombre.trim()) {
      setError("Ingresa un nombre para la cuenta.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await crearCuenta({
        nombre: nombre.trim(),
        tipo,
        monedaId: monedaId || undefined,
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
      <SheetTrigger
        className="flex h-9 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-bold text-primary-foreground shadow-sm transition-all hover:bg-primary-hover"
      >
        <Plus className="size-4" />
        Añadir cuenta
      </SheetTrigger>
      <SheetContent title="Añadir cuenta" description="Registra una cuenta bancaria, efectivo o billetera digital">
        <div className="space-y-4 pb-2">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Nombre
            </label>
            <Input
              placeholder="Ej: Cuenta Nómina, Efectivo, Wise"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className="h-11"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Tipo de cuenta
            </label>
            <div className="grid grid-cols-3 gap-2">
              {TIPOS.map((t) => {
                const Icon = t.icon;
                const activo = tipo === t.valor;
                return (
                  <button
                    key={t.valor}
                    type="button"
                    onClick={() => setTipo(t.valor)}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-center transition-all ${
                      activo
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-border bg-card text-muted-foreground hover:bg-muted/40"
                    }`}
                  >
                    <Icon className="size-5" />
                    <span className="text-[11px] font-bold leading-tight">{t.etiqueta}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {monedasDB.length > 1 && (
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
                Moneda
              </label>
              <Select value={monedaId} onChange={(e) => setMonedaId(e.target.value)}>
                <option value="">Moneda base del espacio</option>
                {monedasDB.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.codigo_iso} ({m.simbolo})
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Saldo inicial (opcional)
            </label>
            <Input
              inputMode="decimal"
              placeholder="0.00"
              value={saldoInicial}
              onChange={(e) => setSaldoInicial(e.target.value.replace(/[^0-9.]/g, ""))}
              className="h-11"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-2.5 text-sm font-semibold text-destructive">
              {error}
            </p>
          )}

          <Button onClick={guardar} disabled={isPending} className="h-12 w-full gap-2 font-bold">
            {isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Wallet className="size-4" />
            )}
            {isPending ? "Creando…" : "Crear cuenta"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
