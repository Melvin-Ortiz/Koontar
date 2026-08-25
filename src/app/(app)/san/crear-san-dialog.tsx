"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Loader2, Users } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { crearSanAction } from "@/lib/queries/san";
import type { CuentaDB } from "@/lib/queries/cuentas";

const PERIODICIDADES = [
  { valor: "semanal", etiqueta: "Semanal" },
  { valor: "quincenal", etiqueta: "Quincenal" },
  { valor: "mensual", etiqueta: "Mensual" },
] as const;

export function CrearSanDialog({ cuentas }: { cuentas: CuentaDB[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [nombre, setNombre] = useState("");
  const [cuotaMonto, setCuotaMonto] = useState("");
  const [periodicidad, setPeriodicidad] = useState<string>("mensual");
  const [numeroParticipantes, setNumeroParticipantes] = useState("10");
  const [miTurnoNumero, setMiTurnoNumero] = useState("1");
  const [cuentaOrigenId, setCuentaOrigenId] = useState(cuentas[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function resetear() {
    setNombre("");
    setCuotaMonto("");
    setPeriodicidad("mensual");
    setNumeroParticipantes("10");
    setMiTurnoNumero("1");
    setError(null);
  }

  function guardar() {
    const participantes = Number.parseInt(numeroParticipantes, 10);
    const turno = Number.parseInt(miTurnoNumero, 10);

    if (!nombre.trim()) return setError("Ingresa un nombre para el SAN.");
    if (!cuotaMonto) return setError("Ingresa el monto de la cuota.");
    if (!Number.isInteger(participantes) || participantes < 2) {
      return setError("El número de participantes debe ser al menos 2.");
    }
    if (!Number.isInteger(turno) || turno < 1 || turno > participantes) {
      return setError("Tu turno debe estar entre 1 y el número de participantes.");
    }

    setError(null);
    startTransition(async () => {
      const result = await crearSanAction({
        nombre: nombre.trim(),
        cuotaMonto,
        periodicidad: periodicidad as "semanal" | "quincenal" | "mensual",
        numeroParticipantes: participantes,
        miTurnoNumero: turno,
        cuentaOrigenId: cuentaOrigenId || undefined,
      });
      if ("id" in result) {
        setOpen(false);
        resetear();
        router.refresh();
      } else {
        setError(result.error ?? "No se pudo crear el SAN.");
      }
    });
  }

  return (
    <Sheet open={open} onOpenChange={(o) => { setOpen(o); if (!o) resetear(); }}>
      <SheetTrigger className="flex h-9 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-bold text-primary-foreground shadow-sm transition-all hover:bg-primary-hover">
        <Plus className="size-4" />
        Crear SAN
      </SheetTrigger>
      <SheetContent title="Crear SAN" description="Registra un San/Susú para rastrear tus cuotas y tu turno de cobro">
        <div className="space-y-4 pb-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Nombre</span>
            <Input placeholder="Ej: San del trabajo" value={nombre} onChange={(e) => setNombre(e.target.value)} className="h-11" />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Monto de la cuota</span>
              <Input
                inputMode="decimal"
                placeholder="0.00"
                value={cuotaMonto}
                onChange={(e) => setCuotaMonto(e.target.value.replace(/[^0-9.]/g, ""))}
                className="h-11"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Periodicidad</span>
              <select
                value={periodicidad}
                onChange={(e) => setPeriodicidad(e.target.value)}
                className="h-11 rounded-xl border border-input bg-card px-3 text-sm font-semibold"
              >
                {PERIODICIDADES.map((p) => (
                  <option key={p.valor} value={p.valor}>{p.etiqueta}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Participantes</span>
              <Input
                inputMode="numeric"
                value={numeroParticipantes}
                onChange={(e) => setNumeroParticipantes(e.target.value.replace(/[^0-9]/g, ""))}
                className="h-11"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Tu turno (Nº)</span>
              <Input
                inputMode="numeric"
                value={miTurnoNumero}
                onChange={(e) => setMiTurnoNumero(e.target.value.replace(/[^0-9]/g, ""))}
                className="h-11"
              />
            </label>
          </div>

          {cuentas.length > 0 && (
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
                Cuenta para las cuotas (opcional)
              </span>
              <select
                value={cuentaOrigenId}
                onChange={(e) => setCuentaOrigenId(e.target.value)}
                className="h-11 rounded-xl border border-input bg-card px-3 text-sm font-semibold"
              >
                <option value="">(elegir al pagar cada cuota)</option>
                {cuentas.map((c) => (
                  <option key={c.id} value={c.id}>{c.nombre}</option>
                ))}
              </select>
            </label>
          )}

          {error && (
            <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-2.5 text-sm font-semibold text-destructive">
              {error}
            </p>
          )}

          <Button onClick={guardar} disabled={isPending} className="h-12 w-full gap-2 font-bold">
            {isPending ? <Loader2 className="size-4 animate-spin" /> : <Users className="size-4" />}
            {isPending ? "Creando…" : "Crear SAN"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
