"use client";

import { useState } from "react";
import { Eye, EyeOff, Target, WalletMinimal } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { Progress } from "@/components/ui/progress";
import { disponibleGastar, ahorroDelMes } from "@/lib/demo-data";

/**
 * Par de tarjetas del prototipo: "Disponible para gastar" (azul) y
 * "Ahorro este mes" (verde), con barra de progreso y detalle inferior.
 */
export function StatCards() {
  const [oculto, setOculto] = useState(false);

  return (
    <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:gap-4">
      <Card className="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary-subtle text-primary">
              <WalletMinimal className="size-[18px]" />
            </span>
            <p className="text-[13px] font-semibold text-muted-foreground">
              Disponible para gastar
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOculto((o) => !o)}
            aria-label={oculto ? "Mostrar montos" : "Ocultar montos"}
            className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted"
          >
            {oculto ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>

        <p className="tabular mt-2.5 text-[26px] font-extrabold leading-none">
          {oculto ? "••••••" : <Money monto={disponibleGastar.monto} decimales={false} className="text-[26px] font-extrabold" />}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          de <Money monto={disponibleGastar.de} decimales={false} className="text-xs font-semibold text-muted-foreground" />
        </p>

        <Progress valor={disponibleGastar.pctPresupuesto} color="primary" className="mt-3" />
        <p className="mt-1.5 text-xs font-semibold text-primary">
          {disponibleGastar.pctPresupuesto}%{" "}
          <span className="font-medium text-muted-foreground">del presupuesto</span>
        </p>
      </Card>

      <Card className="p-4 sm:p-5">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-positive-subtle text-positive">
            <Target className="size-[18px]" />
          </span>
          <p className="text-[13px] font-semibold text-muted-foreground">Ahorro este mes</p>
        </div>

        <p className="tabular mt-2.5 text-[26px] font-extrabold leading-none">
          {oculto ? "••••••" : <Money monto={ahorroDelMes.monto} decimales={false} className="text-[26px] font-extrabold" />}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{ahorroDelMes.pctMeta}% de tu meta</p>

        <Progress valor={ahorroDelMes.pctMeta} color="verde" className="mt-3" />
        <p className="mt-1.5 text-xs font-medium text-muted-foreground">
          Faltan{" "}
          <Money monto={ahorroDelMes.faltan} decimales={false} className="text-xs font-semibold text-positive" />
        </p>
      </Card>
    </div>
  );
}
