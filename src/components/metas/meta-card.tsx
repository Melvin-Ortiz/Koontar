"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Eye, Pencil, Trash2, Archive, EllipsisVertical, Flag } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Money } from "@/components/ui/money";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { MetaImagen } from "./meta-imagen";
import { cn } from "@/lib/utils";
import { formatFecha } from "@/lib/format";
import type { Objetivo } from "@/lib/demo-data";

const PRIORIDAD_BADGE: Record<string, { variant: "positive" | "caution" | "negative"; label: string }> = {
  alta: { variant: "negative", label: "Alta" },
  media: { variant: "caution", label: "Media" },
  baja: { variant: "positive", label: "Baja" },
};

/**
 * Tarjeta de meta para la lista. Muestra imagen miniatura, nombre, fecha,
 * barra de progreso con color de la meta, montos. En modo avanzado agrega
 * badges de categoría y prioridad.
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

  return (
    <Link href={`/metas/${meta.id}`} className="block">
      <Card className="group p-4 transition-all duration-200 hover:shadow-md hover:border-primary/20 active:scale-[0.995]">
        <div className="flex items-start gap-3">
          {/* Imagen miniatura */}
          <MetaImagen
            imagenId={meta.imagen}
            icono={meta.icono}
            color={meta.color}
            size="lg"
          />

          <div className="min-w-0 flex-1">
            {/* Fila: nombre + monto */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{meta.nombre}</p>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <CalendarDays className="size-3.5" />
                  {meta.fechaObjetivo
                    ? formatFecha(meta.fechaObjetivo, true)
                    : "Meta continua"}
                </p>
              </div>
              <div className="flex shrink-0 items-start gap-1">
                <div className="text-right">
                  <Money
                    monto={meta.acumulado}
                    decimales={false}
                    className="block text-sm"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    de{" "}
                    <Money
                      monto={meta.objetivo}
                      decimales={false}
                      className="text-[11px] font-medium text-muted-foreground"
                    />
                  </p>
                </div>
                <DropdownMenu
                  trigger={
                    <span className="inline-flex p-1 text-muted-foreground hover:text-foreground">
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
                      onClick: () => {
                        // TODO: Implementar lógica de archivar
                      },
                    },
                    {
                      label: "Eliminar",
                      icon: <Trash2 className="size-4" />,
                      variant: "danger" as const,
                      separator: true,
                      onClick: () => {
                        // TODO: Implementar lógica de eliminar con confirmación
                      },
                    },
                  ]}
                />
              </div>
            </div>

            {/* Barra de progreso */}
            <div className="mt-2.5 flex items-center gap-2">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full transition-[width] duration-500"
                  style={{
                    width: `${pct}%`,
                    background: `var(--${meta.color})`,
                  }}
                />
              </div>
              <span className="tabular shrink-0 text-xs font-bold">
                {pct}%
              </span>
            </div>

            {/* Montos: ahorrado + faltan */}
            <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-semibold text-positive">
                <Money
                  monto={meta.acumulado}
                  decimales={false}
                  className="text-xs text-positive"
                />{" "}
                ahorrado
              </span>
              {meta.completada ? (
                <span className="font-bold text-positive">
                  ¡Completada! 🎉
                </span>
              ) : (
                <span className="shrink-0 text-muted-foreground">
                  Faltan{" "}
                  <Money
                    monto={faltan}
                    decimales={false}
                    className="text-xs font-semibold text-foreground"
                  />
                </span>
              )}
            </div>

            {/* Badges de modo avanzado */}
            {esAvanzado && (meta.prioridad || meta.aportesMensuales) && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {meta.prioridad && PRIORIDAD_BADGE[meta.prioridad] && (
                  <Badge
                    variant={PRIORIDAD_BADGE[meta.prioridad].variant}
                    size="sm"
                  >
                    <Flag className="size-3" />
                    {PRIORIDAD_BADGE[meta.prioridad].label}
                  </Badge>
                )}
                {meta.aportesMensuales && (
                  <Badge variant="primary" size="sm">
                    <Money
                      monto={meta.aportesMensuales}
                      decimales={false}
                      className="text-[11px]"
                    />
                    /mes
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
