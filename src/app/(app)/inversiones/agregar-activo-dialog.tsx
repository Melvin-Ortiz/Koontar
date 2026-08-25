"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Loader2, TrendingUp } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  crearActivoInversion,
  registrarOperacionInversion,
  actualizarPrecioInversion,
} from "@/lib/queries/inversiones";
import type { MonedaDB } from "@/lib/queries/monedas";

const CLASES = [
  { valor: "accion", etiqueta: "Acción" },
  { valor: "bono", etiqueta: "Bono" },
  { valor: "fondo_mutuo", etiqueta: "Fondo mutuo" },
  { valor: "etf", etiqueta: "ETF" },
  { valor: "cripto", etiqueta: "Cripto" },
  { valor: "inmueble", etiqueta: "Inmueble" },
  { valor: "otro", etiqueta: "Otro" },
] as const;

/**
 * Crea un activo, registra la compra inicial (cantidad + precio) y captura
 * ese precio como el más reciente -- los 3 pasos que v_inversion_posiciones
 * necesita para mostrar una posición con valor de mercado real.
 */
export function AgregarActivoDialog({ monedas }: { monedas: MonedaDB[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [nombre, setNombre] = useState("");
  const [clase, setClase] = useState<string>("accion");
  const [monedaId, setMonedaId] = useState(monedas[0]?.id ?? "");
  const [cantidad, setCantidad] = useState("");
  const [precioUnitario, setPrecioUnitario] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function resetear() {
    setNombre("");
    setClase("accion");
    setCantidad("");
    setPrecioUnitario("");
    setError(null);
  }

  function guardar() {
    if (!nombre.trim()) return setError("Ingresa un nombre para el activo.");
    if (!monedaId) return setError("Selecciona una moneda.");
    if (!cantidad || Number.parseFloat(cantidad) <= 0) return setError("Ingresa una cantidad válida.");
    if (!precioUnitario || Number.parseFloat(precioUnitario) <= 0) return setError("Ingresa un precio unitario válido.");

    setError(null);
    startTransition(async () => {
      const activo = await crearActivoInversion({ nombre: nombre.trim(), clase, monedaId });
      if (!activo.ok) {
        setError(activo.error);
        return;
      }

      const operacion = await registrarOperacionInversion({
        activoInversionId: activo.id,
        tipo: "compra",
        cantidad,
        precioUnitario,
      });
      if ("error" in operacion) {
        setError(operacion.error ?? "No se pudo registrar la compra inicial.");
        return;
      }

      await actualizarPrecioInversion({ activoInversionId: activo.id, precio: precioUnitario });

      setOpen(false);
      resetear();
      router.refresh();
    });
  }

  return (
    <Sheet open={open} onOpenChange={(o) => { setOpen(o); if (!o) resetear(); }}>
      <SheetTrigger className="flex h-9 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-bold text-primary-foreground shadow-sm transition-all hover:bg-primary-hover">
        <Plus className="size-4" />
        Agregar activo
      </SheetTrigger>
      <SheetContent title="Agregar activo" description="Registra el activo y tu compra inicial">
        <div className="space-y-4 pb-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Nombre</span>
            <Input placeholder="Ej: Apple Inc., Fondo XYZ" value={nombre} onChange={(e) => setNombre(e.target.value)} className="h-11" />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Clase</span>
              <select value={clase} onChange={(e) => setClase(e.target.value)} className="h-11 rounded-xl border border-input bg-card px-3 text-sm font-semibold">
                {CLASES.map((c) => <option key={c.valor} value={c.valor}>{c.etiqueta}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Moneda</span>
              <select value={monedaId} onChange={(e) => setMonedaId(e.target.value)} className="h-11 rounded-xl border border-input bg-card px-3 text-sm font-semibold">
                {monedas.map((m) => <option key={m.id} value={m.id}>{m.codigo_iso}</option>)}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Cantidad</span>
              <Input inputMode="decimal" placeholder="0" value={cantidad} onChange={(e) => setCantidad(e.target.value.replace(/[^0-9.]/g, ""))} className="h-11" />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Precio unitario</span>
              <Input inputMode="decimal" placeholder="0.00" value={precioUnitario} onChange={(e) => setPrecioUnitario(e.target.value.replace(/[^0-9.]/g, ""))} className="h-11" />
            </label>
          </div>

          {error && (
            <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-2.5 text-sm font-semibold text-destructive">
              {error}
            </p>
          )}

          <Button onClick={guardar} disabled={isPending} className="h-12 w-full gap-2 font-bold">
            {isPending ? <Loader2 className="size-4 animate-spin" /> : <TrendingUp className="size-4" />}
            {isPending ? "Guardando…" : "Agregar activo"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
