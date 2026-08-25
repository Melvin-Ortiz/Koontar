"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Eye, Pencil, Trash2, Archive, EllipsisVertical, Flag } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Money } from "@/components/ui/money";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { MetaImagen } from "./meta-imagen";
import { formatFecha } from "@/lib/format";
import type { Objetivo } from "@/lib/types";
import { archivarMetaAction, eliminarMetaAction } from "@/lib/queries/metas";

const PRIORIDAD_BADGE: Record<string, { variant: "positive" | "caution" | "negative"; label: string }> = {
  alta: { variant: "negative", label: "Alta" },
  media: { variant: "caution", label: "Media" },
  baja: { variant: "positive", label: "Baja" },
};

/**
 * Tarjeta de meta para la lista. Muestra imagen miniatura, nombre, fecha,
 * barra de progreso con color de la meta, montos.
 */
export function MetaCard({
  meta,
  esAvanzado = false,
}: {
  meta: Objetivo;
  esAvanzado?: boolean;
}) {
  const router = useRouter();
  const pct = Math.min(100, Math.round((meta.acumulado / meta.objetivo) * 100));
  const faltan = Math.max(0, meta.objetivo - meta.acumulado);

  const handleArchivar = async () => {
    if (confirm(`¿Deseas archivar la meta "${meta.nombre}"?`)) {
      const result = await archivarMetaAction(meta.id);
      if (!result.ok) {
        alert(result.error ?? "No se pudo archivar la meta.");
        return;
      }
      router.refresh();
    }
  };

  const handleEliminar = async () => {
    if (confirm(`¿Estás seguro de eliminar la meta "${meta.nombre}"? Esta acción no se puede deshacer.`)) {
      const result = await eliminarMetaAction(meta.id);
      if (!result.ok) {
        alert(result.error ?? "No se pudo eliminar la meta.");
        return;
      }
      router.refresh();
    }
  };

  return (
    <Link href={`/metas/${meta.id}`} className="block">
      <Card className="group p-4 transition-all duration-200 hover:shadow-md hover:border-primary/20 active:scale-[0.995]">
        <div className="flex items-start gap-3">
          {/* Imagen miniatura */}
          <MetaImagen
            imagenId={meta.imagen}
            icono={meta.icono}
            color={meta.color}
            className="size-12 rounded-xl text-base"
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate text-base font-bold text-foreground transition-colors group-hover:text-primary">
                  {meta.nombre}
                </h3>
                {meta.paraQue && (
                  <p className="truncate text-xs font-medium text-muted-foreground">
                    {meta.paraQue}
                  </p>
                )}
              </div>

              {/* Acciones */}
              <div onClick={(e) => e.stopPropagation()} onClickCapture={(e) => e.preventDefault()}>
                <DropdownMenu
                  etiqueta={`Acciones de ${meta.nombre}`}
                  trigger={
                    <span className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
                      <EllipsisVertical className="size-4" />
                    </span>
                  }
                  items={[
                    {
                      label: "Ver meta",
                      icon: <Eye className="size-4" />,
                      onClick: () => router.push(`/metas/${meta.id}`),
                    },
                    {
                      label: "Editar",
                      icon: <Pencil className="size-4" />,
                      onClick: () => router.push(`/metas/${meta.id}/editar`),
                    },
                    {
                      label: "Archivar",
                      icon: <Archive className="size-4" />,
                      onClick: handleArchivar,
                    },
                    {
                      label: "Eliminar",
                      icon: <Trash2 className="size-4" />,
                      variant: "danger" as const,
                      separator: true,
                      onClick: handleEliminar,
                    },
                  ]}
                />
              </div>
            </div>

            {/* Barra de progreso */}
            <div className="mt-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-foreground">
                  <Money monto={meta.acumulado} decimales={false} />
                  <span className="font-normal text-muted-foreground">
                    {" "}de <Money monto={meta.objetivo} decimales={false} />
                  </span>
                </span>
                <span className="tabular font-extrabold text-primary">{pct}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full transition-all duration-500 ease-out"
                  style={{
                    width: `${pct}%`,
                    background: meta.color ? `var(--${meta.color})` : "var(--primary)",
                  }}
                />
              </div>
            </div>

            {/* Metadatos */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              {meta.fechaObjetivo && (
                <div className="flex items-center gap-1">
                  <CalendarDays className="size-3.5" />
                  <span>{formatFecha(meta.fechaObjetivo, true)}</span>
                </div>
              )}

              {faltan > 0 ? (
                <span>
                  Faltan <Money monto={faltan} decimales={false} className="font-semibold text-foreground" />
                </span>
              ) : (
                <span className="font-bold text-positive">¡Meta completada!</span>
              )}
            </div>

            {/* Badges de Modo Avanzado */}
            {esAvanzado && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-border/40 pt-2">
                {meta.categoria && (
                  <Badge variant="outline" size="sm" className="capitalize">
                    {meta.categoria}
                  </Badge>
                )}
                {meta.prioridad && PRIORIDAD_BADGE[meta.prioridad] && (
                  <Badge
                    variant={PRIORIDAD_BADGE[meta.prioridad].variant}
                    size="sm"
                    className="flex items-center gap-1"
                  >
                    <Flag className="size-3" />
                    <span>{PRIORIDAD_BADGE[meta.prioridad].label}</span>
                  </Badge>
                )}
              </div>
            )}
          </div>
        </div>
      </Card>
    </Link>
  );
}
