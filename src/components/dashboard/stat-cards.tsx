"use client";

import { useState } from "react";
import { Eye, EyeOff, PiggyBank, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { Progress } from "@/components/ui/progress";
import { disponibleGastar, ahorroDelMes } from "@/lib/demo-data";

/**
 * Par de tarjetas "Disponible para gastar" / "Ahorro este mes". Siempre en
 * 2 columnas (incluso a 375px) — layout vertical (ícono → etiqueta → cifra)
 * en vez de ícono+etiqueta en la misma fila, para que quepan sin apretarse.
 */
export function StatCards() {
  const [oculto, setOculto] = useState(false);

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
          {oculto ? "••••••" : <Money monto={disponibleGastar.monto} decimales={false} className="text-[21px] font-extrabold sm:text-[26px]" />}
        </p>
        <p className="mt-1 text-[11px] text-muted-foreground sm:text-xs">
          de <Money monto={disponibleGastar.de} decimales={false} className="text-[11px] font-semibold text-muted-foreground sm:text-xs" />
        </p>

        <Progress valor={disponibleGastar.pctPresupuesto} color="primary" className="mt-2.5 sm:mt-3" />
        <p className="mt-1.5 text-[11px] font-semibold text-primary sm:text-xs">
          {disponibleGastar.pctPresupuesto}%{" "}
          <span className="font-medium text-muted-foreground">del presupuesto</span>
        </p>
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
          {oculto ? "••••••" : <Money monto={ahorroDelMes.monto} decimales={false} className="text-[21px] font-extrabold sm:text-[26px]" />}
        </p>
        <p className="mt-1 text-[11px] text-muted-foreground sm:text-xs">{ahorroDelMes.pctMeta}% de tu meta</p>

        <Progress valor={ahorroDelMes.pctMeta} color="verde" className="mt-2.5 sm:mt-3" />
        <p className="mt-1.5 text-[11px] font-medium text-muted-foreground sm:text-xs">
          Faltan{" "}
          <Money monto={ahorroDelMes.faltan} decimales={false} className="text-[11px] font-semibold text-positive sm:text-xs" />
        </p>
      </Card>
    </div>
  );
}
