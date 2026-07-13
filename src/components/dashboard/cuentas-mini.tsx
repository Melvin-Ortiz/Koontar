import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon";
import { Money } from "@/components/ui/money";
import { cuentas } from "@/lib/demo-data";

/** Panel "Cuentas" del prototipo: lista compacta con máscara y saldo. */
export function CuentasMini() {
  const visibles = cuentas.filter((c) => !c.esBolsillo).slice(0, 3);

  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[15px] font-bold">Cuentas</h2>
        <Link
          href="/cuentas"
          className="flex items-center gap-0.5 text-[13px] font-semibold text-primary hover:text-primary-hover"
        >
          Ver todas <ChevronRight className="size-4" />
        </Link>
      </div>

      <ul className="space-y-2.5">
        {visibles.map((c) => (
          <li key={c.id} className="flex items-center gap-3 rounded-xl bg-muted/50 p-2.5">
            <IconTile name={c.icono} color={c.color} className="size-9 rounded-lg" iconClassName="size-4" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{c.nombre}</p>
              {c.mascara && (
                <p className="text-[11px] tracking-widest text-muted-foreground">•••• {c.mascara}</p>
              )}
            </div>
            <Money monto={c.saldo} moneda={c.moneda} className="shrink-0 text-sm" />
          </li>
        ))}
      </ul>
    </Card>
  );
}
