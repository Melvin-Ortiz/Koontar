"use client";

import { CheckCircle2, Circle } from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { IconTile } from "@/components/ui/icon";
import { Money } from "@/components/ui/money";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatFecha } from "@/lib/format";
import type { Movimiento } from "@/lib/demo-data";

const NOMBRE_TIPO: Record<Movimiento["tipo"], string> = {
  ingreso: "Ingreso",
  gasto: "Gasto",
  transferencia_interna: "Transferencia interna",
  pago_deuda: "Pago de deuda",
  ajuste: "Ajuste",
};

/**
 * Detalle completo de una transacción. Las listas muestran descripciones
 * cortas; todo lo demás (notas, subcategoría, cuenta destino, marcas,
 * conciliación) vive aquí — un toque de distancia.
 */
export function TransaccionDetail({
  mov,
  onOpenChange,
}: {
  mov: Movimiento | null;
  onOpenChange: (o: boolean) => void;
}) {
  if (!mov) return null;

  const esEntrada = mov.tipo === "ingreso";
  const esNeutro = mov.tipo === "transferencia_interna" || mov.tipo === "ajuste";
  const hora = new Date(mov.fecha).toLocaleTimeString("es-DO", {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent title="Detalle de transacción">
        <div className="space-y-4">
          {/* Encabezado con monto grande */}
          <div className="flex flex-col items-center gap-2 rounded-2xl bg-muted/50 px-4 py-6 text-center">
            <IconTile
              name={mov.categoriaIcono}
              color={mov.categoriaColor}
              className="size-12 rounded-2xl"
              iconClassName="size-6"
            />
            <p className="text-base font-bold">{mov.descripcion}</p>
            <Money
              monto={esNeutro ? mov.monto : (esEntrada ? 1 : -1) * mov.monto}
              moneda={mov.moneda}
              signoExplicito={!esNeutro}
              className={cn(
                "text-3xl font-extrabold",
                esEntrada && "text-positive",
                !esEntrada && !esNeutro && "text-negative",
              )}
            />
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <Badge variant="primary" size="sm">{NOMBRE_TIPO[mov.tipo]}</Badge>
              {mov.esHormiga && <Badge variant="caution" size="sm">Gasto hormiga</Badge>}
              {mov.esExtraordinario && <Badge variant="outline" size="sm">Extraordinario</Badge>}
            </div>
          </div>

          {/* Ficha de datos */}
          <dl className="divide-y divide-border rounded-2xl border border-border">
            <Fila k="Fecha" v={`${formatFecha(mov.fecha, true)} · ${hora}`} />
            {mov.categoria && <Fila k="Categoría" v={mov.categoria} />}
            {mov.subcategoria && <Fila k="Subcategoría" v={mov.subcategoria} />}
            <Fila k={mov.tipo === "transferencia_interna" ? "Desde" : "Cuenta"} v={mov.cuenta} />
            {mov.cuentaDestino && <Fila k="Hacia" v={mov.cuentaDestino} />}
            <Fila
              k="Conciliado con banco"
              v={
                mov.conciliado ? (
                  <span className="flex items-center gap-1.5 text-positive">
                    <CheckCircle2 className="size-4" /> Sí
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <Circle className="size-4" /> Pendiente
                  </span>
                )
              }
            />
            {mov.notas && <Fila k="Notas" v={mov.notas} />}
          </dl>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Fila({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3">
      <dt className="shrink-0 text-sm text-muted-foreground">{k}</dt>
      <dd className="min-w-0 text-right text-sm font-semibold [overflow-wrap:anywhere]">{v}</dd>
    </div>
  );
}
