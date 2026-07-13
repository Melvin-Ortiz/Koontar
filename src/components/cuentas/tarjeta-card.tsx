import { CreditCard, CalendarClock } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { Progress } from "@/components/ui/progress";
import { formatPorcentaje } from "@/lib/format";
import type { Semaforo, Tarjeta } from "@/lib/demo-data";
import { semaforoText } from "@/components/ui/semaforo";
import { cn } from "@/lib/utils";

/**
 * Umbrales de utilización por defecto (5.5.4): verde <30%, amarillo 30-50%,
 * rojo >50%. Editables en el sistema real.
 */
function semaforoUtilizacion(pct: number): Semaforo {
  if (pct > 50) return "rojo";
  if (pct >= 30) return "amarillo";
  return "verde";
}

export function TarjetaCard({ tarjeta }: { tarjeta: Tarjeta }) {
  const util = (tarjeta.saldo / tarjeta.limite) * 100;
  const estado = semaforoUtilizacion(util);
  const disponible = tarjeta.limite - tarjeta.saldo;

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div
            className="flex size-11 items-center justify-center rounded-2xl text-white"
            style={{ background: `var(--${tarjeta.color})` }}
          >
            <CreditCard className="size-[22px]" />
          </div>
          <div>
            <p className="text-sm font-bold">{tarjeta.alias}</p>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {tarjeta.emisor} · {tarjeta.red}
            </p>
          </div>
        </div>
        <span className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
          <CalendarClock className="size-3.5" />
          Corta en {tarjeta.diasHastaCorte} días
        </span>
      </div>

      <div className="mt-4 flex items-end justify-between">
        <div>
          <p className="text-xs font-medium text-muted-foreground">Saldo usado</p>
          <Money monto={tarjeta.saldo} moneda={tarjeta.moneda} decimales={false} className="text-xl" />
        </div>
        <div className="text-right">
          <p className="text-xs font-medium text-muted-foreground">Disponible</p>
          <Money monto={disponible} moneda={tarjeta.moneda} decimales={false} className="text-base text-positive" />
        </div>
      </div>

      <div className="mt-3">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Utilización</span>
          <span className={cn("tabular font-bold", semaforoText[estado])}>
            {formatPorcentaje(util)}
          </span>
        </div>
        <Progress valor={util} color={estado} />
        <p className="tabular mt-1.5 text-[11px] text-muted-foreground">
          Límite {" "}
          <Money monto={tarjeta.limite} moneda={tarjeta.moneda} decimales={false} className="text-[11px] font-medium text-muted-foreground" />
        </p>
      </div>
    </Card>
  );
}
