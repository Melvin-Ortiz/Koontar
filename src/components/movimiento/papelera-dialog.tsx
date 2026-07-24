"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, ArchiveRestore, Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { formatFecha, formatFechaRelativa, type CodigoMoneda } from "@/lib/format";
import { restaurarMovimientoAction, type MovimientoAnuladoDB } from "@/lib/queries/movimientos";
import type { CuentaDB } from "@/lib/queries/cuentas";
import type { CategoriaDB } from "@/lib/queries/categorias";
import { estaEnPeriodoCerrado, type RangoPeriodoCerrado } from "@/lib/cierre";

interface PapeleraDialogProps {
  movimientos: MovimientoAnuladoDB[];
  cuentasDB: CuentaDB[];
  categoriasDB: CategoriaDB[];
  periodosCerrados: RangoPeriodoCerrado[];
}

/**
 * Papelera de movimientos (§5.19): el estado `anulado` ya existía desde la
 * fase de edición/anulación -- esto es lo que faltaba, una vista real para
 * verlos y restaurarlos, en vez del botón "Papelera" que no llevaba a
 * ningún lado. Borrado definitivo automático (ej. a los 30 días) queda
 * fuera de esta fase, documentado como pendiente explícito.
 */
export function PapeleraDialog({ movimientos, cuentasDB, categoriasDB, periodosCerrados }: PapeleraDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [restaurandoId, setRestaurandoId] = useState<string | null>(null);

  const cuentasMap = new Map(cuentasDB.map((c) => [c.id, c]));
  const categoriasMap = new Map(categoriasDB.map((c) => [c.id, c]));

  async function handleRestaurar(id: string, descripcion: string) {
    if (!confirm(`¿Restaurar "${descripcion}"? Vuelve a afectar el saldo correspondiente.`)) return;
    setRestaurandoId(id);
    const res = await restaurarMovimientoAction(id);
    setRestaurandoId(null);
    if (!res.ok) {
      alert(res.error);
      return;
    }
    router.refresh();
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label="Papelera"
        className="flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-bold text-foreground shadow-sm transition-all hover:bg-muted/50"
      >
        <Trash2 className="size-4" />
        Papelera
        {movimientos.length > 0 && (
          <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">
            {movimientos.length}
          </span>
        )}
      </SheetTrigger>
      <SheetContent title="Papelera" description="Movimientos anulados -- puedes restaurarlos cuando quieras">
        {movimientos.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">La papelera está vacía.</p>
        ) : (
          <div className="space-y-2 pb-2">
            {movimientos.map((m) => {
              const cuentaId = m.cuenta_origen_id ?? m.cuenta_destino_id ?? m.tarjeta_id;
              const cuenta = cuentaId ? cuentasMap.get(cuentaId) : null;
              const categoria = m.categoria_id ? categoriasMap.get(m.categoria_id) : null;
              const moneda = (cuenta?.moneda?.codigo_iso as CodigoMoneda) ?? "DOP";
              const bloqueado = estaEnPeriodoCerrado(m.fecha, periodosCerrados);
              return (
                <Card key={m.id} className="space-y-1.5 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">{m.descripcion ?? categoria?.nombre ?? "Movimiento"}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatFecha(m.fecha, true)} · {cuenta?.nombre ?? "Cuenta"}
                      </p>
                    </div>
                    <Money monto={m.monto} moneda={moneda} decimales={false} className="shrink-0 text-sm font-bold" />
                  </div>
                  {m.motivo_estado && (
                    <p className="text-[11px] text-muted-foreground italic">"{m.motivo_estado}"</p>
                  )}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <p className="text-[10px] text-muted-foreground">
                      Anulado {m.fecha_estado ? formatFechaRelativa(m.fecha_estado) : ""}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleRestaurar(m.id, m.descripcion ?? "este movimiento")}
                      disabled={bloqueado || restaurandoId === m.id}
                      title={bloqueado ? "Periodo cerrado -- reabre el periodo para restaurar" : "Restaurar"}
                      className="flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-bold text-foreground transition-colors hover:bg-muted disabled:opacity-40"
                    >
                      {restaurandoId === m.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <ArchiveRestore className="size-3.5" />
                      )}
                      Restaurar
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
