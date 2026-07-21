import Link from "next/link";
import { ChevronRight, Plus, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon";
import { Money } from "@/components/ui/money";
import type { CuentaDB } from "@/lib/queries/cuentas";
import type { CodigoMoneda } from "@/lib/format";

export interface CuentasMiniProps {
  cuentas?: CuentaDB[];
}

/** Panel "Cuentas" del prototipo: lista compacta con alias y saldo. */
export function CuentasMini({ cuentas = [] }: CuentasMiniProps) {
  const visibles = cuentas.filter((c) => !c.cuenta_padre_id).slice(0, 3);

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

      {visibles.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-6 text-center text-muted-foreground">
          <Wallet className="mb-2 size-7 opacity-40" />
          <p className="text-xs font-semibold">No tienes cuentas registradas</p>
          <Link
            href="/cuentas"
            className="mt-3 flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow-sm transition-colors hover:bg-primary-hover"
          >
            <Plus className="size-3.5" />
            Crear primera cuenta
          </Link>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {visibles.map((c) => (
            <li key={c.id} className="flex items-center gap-3 rounded-xl bg-muted/50 p-2.5">
              <IconTile
                name={c.tipo === "efectivo" ? "Banknote" : c.tipo === "billetera_digital" ? "Smartphone" : "Landmark"}
                color={c.color ?? "chart-1"}
                className="size-9 rounded-lg"
                iconClassName="size-4"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{c.nombre}</p>
                {c.alias && (
                  <p className="truncate text-[11px] text-muted-foreground">{c.alias}</p>
                )}
              </div>
              <Money
                monto={c.saldo_actual}
                moneda={(c.moneda?.codigo_iso as CodigoMoneda) ?? "DOP"}
                className="shrink-0 text-sm"
              />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

