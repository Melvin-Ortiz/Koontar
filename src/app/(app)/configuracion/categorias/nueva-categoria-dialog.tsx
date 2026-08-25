"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger, SheetClose } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { crearCategoriaAction } from "./actions";

const MACRO_OPCIONES: { valor: "necesidad" | "deseo" | "ahorro_deuda"; etiqueta: string }[] = [
  { valor: "necesidad", etiqueta: "Necesidad" },
  { valor: "deseo", etiqueta: "Deseo" },
  { valor: "ahorro_deuda", etiqueta: "Ahorro / deuda" },
];

interface NuevaCategoriaDialogProps {
  /** Si se pasa, el formulario crea una SUBcategoría fija bajo este padre (tipo y macro-grupo se heredan, no se piden). */
  padre?: { id: string; nombre: string };
  /** Estilo de disparador -- botón grande en el header o ícono "+" compacto por tarjeta. */
  variante?: "boton" | "icono";
}

/**
 * Crear categoría o subcategoría (doc 5.1.3, 5.2.7). Antes de esta fase solo
 * existía re-sembrar el catálogo completo o reasignar etiqueta -- no había
 * forma de agregar una categoría individual.
 */
export function NuevaCategoriaDialog({ padre, variante = "boton" }: NuevaCategoriaDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState<"gasto" | "ingreso">("gasto");
  const [macro, setMacro] = useState<"necesidad" | "deseo" | "ahorro_deuda">("necesidad");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function resetAlAbrir(v: boolean) {
    setOpen(v);
    if (v) {
      setNombre("");
      setTipo("gasto");
      setMacro("necesidad");
      setError(null);
    }
  }

  async function guardar() {
    if (!nombre.trim()) {
      setError("Ingresa un nombre.");
      return;
    }
    setGuardando(true);
    setError(null);
    const res = await crearCategoriaAction({
      nombre,
      tipo,
      categoriaPadreId: padre?.id,
      macroCategoria: !padre && tipo === "gasto" ? macro : undefined,
    });
    setGuardando(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setOpen(false);
    router.refresh();
  }

  return (
    <Sheet open={open} onOpenChange={resetAlAbrir}>
      <SheetTrigger
        className={
          variante === "boton"
            ? "flex h-9 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-bold text-primary-foreground shadow-sm transition-all hover:bg-primary-hover"
            : "flex size-7 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        }
        aria-label={padre ? `Nueva subcategoría de ${padre.nombre}` : "Nueva categoría"}
      >
        <Plus className="size-4" />
        {variante === "boton" && (padre ? "Subcategoría" : "Nueva categoría")}
      </SheetTrigger>
      <SheetContent
        title={padre ? `Nueva subcategoría de "${padre.nombre}"` : "Nueva categoría"}
        description={
          padre
            ? "Hereda el tipo y el macro-grupo de su categoría padre."
            : "Categoría principal del árbol -- podrás agregarle subcategorías después."
        }
      >
        <div className="space-y-4 pb-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Nombre</span>
            <input
              type="text"
              autoFocus
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder={padre ? "ej. Streaming" : "ej. Entretenimiento"}
              className="h-12 rounded-xl border border-input bg-card px-3.5 text-base font-semibold"
            />
          </label>

          {!padre && (
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">Tipo</span>
              <Select value={tipo} onChange={(e) => setTipo(e.target.value as "gasto" | "ingreso")}>
                <option value="gasto">Gasto</option>
                <option value="ingreso">Ingreso</option>
              </Select>
            </label>
          )}

          {!padre && tipo === "gasto" && (
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
                Macro-grupo (para presupuesto)
              </span>
              <Select value={macro} onChange={(e) => setMacro(e.target.value as typeof macro)}>
                {MACRO_OPCIONES.map((m) => (
                  <option key={m.valor} value={m.valor}>{m.etiqueta}</option>
                ))}
              </Select>
            </label>
          )}

          {error && (
            <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-2.5 text-sm font-semibold text-destructive">
              {error}
            </p>
          )}

          <Button onClick={guardar} disabled={guardando} className="h-12 w-full gap-2 font-bold">
            {guardando ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            {guardando ? "Creando…" : "Crear"}
          </Button>
          <SheetClose className="w-full text-center text-xs font-semibold text-muted-foreground hover:text-foreground">
            Cancelar
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}
