import { Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { getFlujoReal } from "@/lib/queries/resumen";

/**
 * Flujo de caja — Conectado a los movimientos reales de Supabase.
 * Muestra los totales del mes actual e indica si falta historial acumulado.
 */
export default async function FlujoPage() {
  const flujoData = await getFlujoReal().catch(() => ({
    totalesMes: { ingresos: "0.00", gastos: "0.00", ahorro: "0.00" },
    serieHistorica: [],
    tieneHistoricoMultiplesMeses: false,
  }));

  const { totalesMes, tieneHistoricoMultiplesMeses } = flujoData;

  return (
    <div className="space-y-4">
      <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Flujo de caja</h1>

      {/* Mes actual real */}
      <Card className="divide-y divide-border p-0">
        <Fila etiqueta="Ingresos del mes" color="bg-positive" monto={totalesMes.ingresos} clase="text-positive" />
        <Fila etiqueta="Gastos del mes" color="bg-negative" monto={totalesMes.gastos} clase="text-negative" />
        <Fila etiqueta="Ahorro / Flujo neto" color="bg-primary" monto={totalesMes.ahorro} clase="text-primary" />
      </Card>

      {/* Nota si no hay múltiples meses de historial */}
      {!tieneHistoricoMultiplesMeses && (
        <Card className="p-4 bg-muted/40 flex items-center gap-3 text-xs text-muted-foreground border border-border/60">
          <Info className="size-4 shrink-0 text-[#1B7E85]" />
          <span>El historial aparecerá al completar el primer cierre mensual.</span>
        </Card>
      )}
    </div>
  );
}

function Fila({
  etiqueta,
  color,
  monto,
  clase,
}: {
  etiqueta: string;
  color: string;
  monto: string;
  clase: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3.5">
      <p className="flex items-center gap-2.5 text-sm font-semibold">
        <span className={`size-2.5 rounded-full ${color}`} />
        {etiqueta}
      </p>
      <Money monto={monto} decimales={false} className={`text-base font-extrabold ${clase}`} />
    </div>
  );
}
