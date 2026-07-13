import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon";

export const metadata: Metadata = { title: "Reportes" };

/**
 * Reportes (5.14) — menú del catálogo. Cada reporte responde una pregunta;
 * los detalles interactivos y la exportación PDF/CSV llegan en Fase 2/5.
 */
const REPORTES = [
  { titulo: "Resumen mensual", descripcion: "Ingresos, gastos y ahorro", icono: "Receipt", color: "chart-4", href: "/flujo" },
  { titulo: "Gastos por categoría", descripcion: "Análisis detallado", icono: "LayoutGrid", color: "chart-6", href: "/transacciones" },
  { titulo: "Flujo de caja", descripcion: "Entradas y salidas de efectivo", icono: "ArrowRightLeft", color: "chart-2", href: "/flujo" },
  { titulo: "Evolución patrimonial", descripcion: "Crecimiento de tu patrimonio", icono: "TrendingUp", color: "chart-1", href: "/patrimonio" },
  { titulo: "Deudas", descripcion: "Estado de tus deudas", icono: "Scale", color: "chart-3", href: "/deudas" },
  { titulo: "Inversiones", descripcion: "Rendimiento de inversiones", icono: "Landmark", color: "chart-5", href: "/inversiones" },
];

export default function ReportesPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Reportes</h1>

      <Card className="divide-y divide-border p-0">
        {REPORTES.map((r) => (
          <Link
            key={r.titulo}
            href={r.href}
            className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/50"
          >
            <IconTile name={r.icono} color={r.color} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{r.titulo}</p>
              <p className="truncate text-xs text-muted-foreground">{r.descripcion}</p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        ))}
      </Card>

      <p className="px-1 text-xs leading-relaxed text-muted-foreground">
        Todos los reportes serán exportables (PDF/CSV) y filtrables por fecha,
        cuenta y moneda cuando se conecten a tus datos reales.
      </p>
    </div>
  );
}
