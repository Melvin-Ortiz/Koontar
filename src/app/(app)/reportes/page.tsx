import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon";
import { REPORTES } from "@/lib/reportes";

export const metadata: Metadata = { title: "Reportes" };

/**
 * Índice de reportes (§5.14).
 *
 * Antes esta pantalla era un menú de cinco enlaces a otras secciones de la app
 * ("Gastos por categoría → /dashboard"). No era un módulo de reportes: era una
 * segunda navegación que llevaba a sitios que ya estaban en el menú, y ninguno
 * de esos destinos admitía rango de fechas ni exportación, que es la mitad de lo
 * que §5.14 define.
 *
 * Ahora la lista sale del catálogo y cada entrada lleva a un reporte de verdad.
 * Añadir uno es añadir una fila en `REPORTES` y un caso en `getDatosReporte`:
 * el rango y la exportación vienen dados por la ruta compartida.
 */
export default function ReportesPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Reportes</h1>
        <p className="text-sm text-muted-foreground">
          Cada reporte responde una pregunta. Todos se filtran por fecha y se exportan.
        </p>
      </div>

      <Card className="divide-y divide-border p-0">
        {REPORTES.map((r) => (
          <Link
            key={r.slug}
            href={`/reportes/${r.slug}`}
            className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/50"
          >
            <IconTile name={r.icono} color={r.color} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{r.titulo}</p>
              <p className="truncate text-xs text-muted-foreground">{r.pregunta}</p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        ))}
      </Card>
    </div>
  );
}
