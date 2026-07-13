import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { MovimientoItem } from "@/components/movimiento/movimiento-item";
import { movimientos } from "@/lib/demo-data";

export function MovimientosRecientes({ limite = 6 }: { limite?: number }) {
  return (
    <Card>
      <div className="flex items-center justify-between px-5 pt-5 sm:px-6 sm:pt-6">
        <h2 className="text-base font-bold tracking-tight">Movimientos recientes</h2>
        <Link
          href="/movimientos"
          className="flex items-center gap-0.5 text-sm font-semibold text-primary transition-colors hover:text-primary-hover"
        >
          Ver todo
          <ChevronRight className="size-4" />
        </Link>
      </div>
      <CardContent className="pt-1">
        <ul className="divide-y divide-border">
          {movimientos.slice(0, limite).map((m) => (
            <li key={m.id}>
              <MovimientoItem mov={m} />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
