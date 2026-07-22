import { Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { getFlujoReal } from "@/lib/queries/resumen";
import { HistoricoFlujoChart } from "./historico-flujo-chart";

/**
 * Flujo de caja — Conectado a los movimientos reales de Supabase.
 * Muestra los totales del mes actual y el histórico de los últimos meses
 * con movimientos.
 */
export default async function FlujoPage() {
  // Contenido principal: si falla, propaga al error boundary de la ruta en
  // vez de mostrar RD$0 como si el usuario no tuviera ingresos ni gastos.
  const { totalesMes, serieHistorica, tieneHistoricoMultiplesMeses } = await getFlujoReal();

  return (
    <div className="space-y-4">
      <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Flujo de caja</h1>

      {/* Mes actual real */}
      <Card className="divide-y divide-border p-0">
        <Fila etiqueta="Ingresos del mes" color="bg-positive" monto={totalesMes.ingresos} clase="text-positive" />
        <Fila etiqueta="Gastos del mes" color="bg-negative" monto={totalesMes.gastos} clase="text-negative" />
        <Fila etiqueta="Ahorro / Flujo neto" color="bg-primary" monto={totalesMes.ahorro} clase="text-primary" />
      </Card>

      {tieneHistoricoMultiplesMeses ? (
        <section className="space-y-2.5">
          <h2 className="text-[15px] font-bold">Histórico (últimos meses)</h2>
          <Card className="p-4 sm:p-5">
            <HistoricoFlujoChart data={serieHistorica} />
          </Card>
        </section>
      ) : (
        <Card className="p-4 bg-muted/40 flex items-center gap-3 text-xs text-muted-foreground border border-border/60">
          <Info className="size-4 shrink-0 text-primary" />
          <span>El histórico aparecerá cuando tengas movimientos en más de un mes.</span>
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
