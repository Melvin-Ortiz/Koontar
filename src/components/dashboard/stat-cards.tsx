"use client";

import { useState } from "react";
import { Eye, EyeOff, PiggyBank, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { Progress } from "@/components/ui/progress";

export interface StatCardsProps {
  disponibleTotal?: string | number;
  /** % ya gastado del presupuesto del mes. `null`/`undefined` = sin presupuesto asignado aún. */
  pctPresupuesto?: number | null;
  /** Ahorro real del mes (ingresos − gastos, Dinero.js). Puede ser negativo. */
  ahorroMes: string | number;
  /** Suma de aporte_mensual_sugerido de las metas activas. `null` = sin metas con meta mensual. */
  metaAhorroMensual?: number | null;
}

/**
 * Par de tarjetas "Disponible para gastar" / "Ahorro este mes".
 */
export function StatCards({ disponibleTotal, pctPresupuesto, ahorroMes, metaAhorroMensual }: StatCardsProps) {
  const [oculto, setOculto] = useState(false);
  const montoDisponible = disponibleTotal ?? 0;
  const ahorroNum = Number(ahorroMes);
  const tieneMetaAhorro = !!metaAhorroMensual && metaAhorroMensual > 0;
  const pctMeta = tieneMetaAhorro ? Math.max(0, Math.min(100, Math.round((ahorroNum / metaAhorroMensual!) * 100))) : 0;
  const faltanMeta = tieneMetaAhorro ? Math.max(0, metaAhorroMensual! - ahorroNum) : 0;

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
      <Card className="p-3.5 sm:p-5">
        <div className="flex items-start justify-between gap-1.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-subtle text-primary">
            <Wallet className="size-[18px]" />
          </span>
          <button
            type="button"
            onClick={() => setOculto((o) => !o)}
            aria-label={oculto ? "Mostrar montos" : "Ocultar montos"}
            className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted"
          >
            {oculto ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>

        <p className="mt-2 text-[12px] font-semibold leading-tight text-muted-foreground sm:text-[13px]">
          Disponible para gastar
        </p>
        <p className="tabular mt-1 text-[21px] font-extrabold leading-none sm:text-[26px]">
          {oculto ? "••••••" : <Money monto={montoDisponible} decimales={false} className="text-[21px] font-extrabold sm:text-[26px]" />}
        </p>
        <p className="mt-1 text-[11px] text-muted-foreground sm:text-xs">
          Saldo total en cuentas
        </p>

        {pctPresupuesto != null ? (
          <>
            <Progress valor={pctPresupuesto} color="primary" className="mt-2.5 sm:mt-3" />
            <p className="mt-1.5 text-[11px] font-semibold text-primary sm:text-xs">
              {pctPresupuesto}%{" "}
              <span className="font-medium text-muted-foreground">del presupuesto</span>
            </p>
          </>
        ) : (
          <p className="mt-2.5 text-[11px] text-muted-foreground sm:text-xs">Sin presupuesto asignado</p>
        )}
      </Card>

      <Card className="p-3.5 sm:p-5">
        <div className="flex items-start justify-between gap-1.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-positive-subtle text-positive">
            <PiggyBank className="size-[18px]" />
          </span>
          <span className="size-7 shrink-0" aria-hidden />
        </div>

        <p className="mt-2 text-[12px] font-semibold leading-tight text-muted-foreground sm:text-[13px]">
          Ahorro este mes
        </p>
        <p className="tabular mt-1 text-[21px] font-extrabold leading-none sm:text-[26px]">
          {oculto ? "••••••" : <Money monto={ahorroMes} decimales={false} className="text-[21px] font-extrabold sm:text-[26px]" />}
        </p>

        {tieneMetaAhorro ? (
          <>
            <p className="mt-1 text-[11px] text-muted-foreground sm:text-xs">{pctMeta}% de tu meta</p>
            <Progress valor={pctMeta} color="verde" className="mt-2.5 sm:mt-3" />
            <p className="mt-1.5 text-[11px] font-medium text-muted-foreground sm:text-xs">
              Faltan{" "}
              <Money monto={faltanMeta} decimales={false} className="text-[11px] font-semibold text-positive sm:text-xs" />
            </p>
          </>
        ) : (
          <p className="mt-1 text-[11px] text-muted-foreground sm:text-xs">Ingresos menos gastos del mes</p>
        )}
      </Card>
    </div>
  );
}

