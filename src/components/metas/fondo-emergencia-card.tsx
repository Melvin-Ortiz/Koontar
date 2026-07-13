import { Shield, Info } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { Progress } from "@/components/ui/progress";
import { SemaforoPill } from "@/components/ui/semaforo";
import type { Semaforo } from "@/lib/demo-data";
import { objetivos } from "@/lib/demo-data";

/**
 * Fondo de emergencia — meta protegida (5.7). Muestra la cobertura en meses
 * (semáforo: rojo <1, amarillo 1-3, verde ≥ objetivo) además del progreso
 * monetario, y recuerda el plan de reposición.
 */
export function FondoEmergenciaCard() {
  const fe = objetivos.find((o) => o.tipo === "fondo_emergencia")!;
  const coberturaMeses = 3.5;
  const objetivoMeses = 6;
  const pct = Math.round((fe.acumulado / fe.objetivo) * 100);
  const estado: Semaforo = coberturaMeses < 1 ? "rojo" : coberturaMeses < 3 ? "amarillo" : "amarillo";

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-3 border-b border-border bg-muted/40 px-5 py-4 sm:px-6">
        <div className="flex size-11 items-center justify-center rounded-2xl bg-primary/12 text-primary">
          <Shield className="size-6" />
        </div>
        <div className="flex-1">
          <p className="text-base font-bold">{fe.nombre}</p>
          <p className="text-xs text-muted-foreground">{fe.paraQue}</p>
        </div>
        <SemaforoPill estado={estado}>{coberturaMeses} de {objetivoMeses} meses</SemaforoPill>
      </div>

      <CardContent className="space-y-4 p-5 sm:p-6">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Acumulado</p>
            <Money monto={fe.acumulado} decimales={false} className="text-2xl" />
          </div>
          <div className="text-right">
            <p className="text-xs font-medium text-muted-foreground">Objetivo</p>
            <Money monto={fe.objetivo} decimales={false} className="text-lg text-muted-foreground" />
          </div>
        </div>

        <Progress valor={pct} color="primary" alto="lg" />

        <div className="flex items-start gap-2 rounded-xl bg-muted/50 px-3.5 py-3 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" />
          <p>
            Te faltan <Money monto={fe.objetivo - fe.acumulado} decimales={false} className="text-xs font-semibold text-foreground" /> para cubrir 6 meses.
            Aportando <span className="font-semibold text-foreground">RD$5,750</span> al mes lo completas en 12 meses.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
