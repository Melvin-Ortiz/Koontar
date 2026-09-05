import { Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { getFlujoReal } from "@/lib/queries/resumen";
import { HistoricoFlujoChart } from "./historico-flujo-chart";
import { ProyeccionChart } from "./proyeccion-chart";
import { getProyeccionFlujo } from "@/lib/queries/proyeccion";

/**
 * Flujo de caja — Conectado a los movimientos reales de Supabase.
 * Muestra los totales del mes actual y el histórico de los últimos meses
 * con movimientos.
 */
export default async function FlujoPage() {
  // Contenido principal: si falla, propaga al error boundary de la ruta en
  // vez de mostrar RD$0 como si el usuario no tuviera ingresos ni gastos.
  const { totalesMes, serieHistorica, tieneHistoricoMultiplesMeses } = await getFlujoReal();

  // La proyección es contenido secundario: si falla, la pantalla sigue
  // sirviendo para lo que sirve hoy. Un error aquí no puede tumbar el flujo del
  // mes, que es el dato real.
  const proyeccion = await getProyeccionFlujo().catch(() => null);

  return (
    <div className="space-y-4">
      <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Flujo de caja</h1>

      {/* Mes actual real */}
      <Card className="divide-y divide-border p-0">
        <Fila etiqueta="Ingresos del mes" color="bg-positive" monto={totalesMes.ingresos} clase="text-positive" />
        <Fila etiqueta="Gastos del mes" color="bg-negative" monto={totalesMes.gastos} clase="text-negative" />
        <Fila etiqueta="Ahorro / Flujo neto" color="bg-primary" monto={totalesMes.ahorro} clase="text-primary" />
      </Card>

      {proyeccion && proyeccion.meses.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[15px] font-bold">Proyección (próximos meses)</h2>
            {/*
              La confianza va al lado del número, nunca dentro. Es el mismo
              criterio que el score de salud: "cuánto vale esta cifra" y "cuánto
              me puedo fiar de ella" son dos ejes, y mezclarlos pierde los dos.
            */}
            <span className="shrink-0 text-[11px] font-semibold text-muted-foreground">
              confianza {proyeccion.confianza}
            </span>
          </div>

          <Card className="p-4 sm:p-5">
            <ProyeccionChart meses={proyeccion.meses} />

            <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
              Suma tus recurrentes programados, el promedio de gasto variable de
              los últimos {proyeccion.mesesHistorial}{" "}
              {proyeccion.mesesHistorial === 1 ? "mes" : "meses"} y los eventos con fecha conocida.
            </p>
          </Card>

          {proyeccion.primerMesEnRojo && (
            <Card className="flex items-start gap-3 border-negative/30 bg-negative-subtle p-4 text-xs">
              <Info className="mt-0.5 size-4 shrink-0 text-negative" />
              <span className="text-foreground">
                Al ritmo actual, tu saldo se pone en negativo en{" "}
                <strong>{proyeccion.primerMesEnRojo}</strong>. Todavía hay tiempo de ajustar.
              </span>
            </Card>
          )}
        </section>
      )}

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
