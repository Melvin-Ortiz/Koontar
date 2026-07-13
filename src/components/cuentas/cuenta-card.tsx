import { Landmark, Wallet, Smartphone, PiggyBank } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Cuenta } from "@/lib/demo-data";

const ICONO_TIPO = {
  bancaria: Landmark,
  efectivo: Wallet,
  billetera_digital: Smartphone,
  bolsillo_virtual: PiggyBank,
  inversion: PiggyBank,
} as const;

export function CuentaCard({ cuenta }: { cuenta: Cuenta }) {
  const Icon = ICONO_TIPO[cuenta.tipo];
  return (
    <Card className="flex items-center gap-3.5 p-4 transition-shadow hover:shadow-md">
      <div
        className="flex size-11 shrink-0 items-center justify-center rounded-2xl text-white"
        style={{ background: `var(--${cuenta.color})` }}
      >
        <Icon className="size-[22px]" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-bold">{cuenta.nombre}</p>
          {cuenta.moneda !== "DOP" && (
            <Badge variant="outline" size="sm">{cuenta.moneda}</Badge>
          )}
        </div>
        <p className="truncate text-xs text-muted-foreground">
          {cuenta.banco ?? "Efectivo"}
          {cuenta.esBolsillo && " · bolsillo"}
        </p>
      </div>
      <Money
        monto={cuenta.saldo}
        moneda={cuenta.moneda}
        className={cn("shrink-0 text-base", cuenta.saldo < 0 && "text-negative")}
      />
    </Card>
  );
}
